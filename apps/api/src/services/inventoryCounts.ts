import { InventoryCountStatus, MovementType, Prisma, type PrismaClient } from '@prisma/client';
import type { Actor } from '../ledger.js';
import { lockStock } from '../ledger.js';
import { ConflictError, NotFoundError, ValidationError } from '../errors.js';

const MAX_QUANTITY = 2147483647;

function requiredString(value: unknown, name: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500 || value.includes('\0')) {
    throw new ValidationError(`Invalid ${name}`);
  }
  return value.trim();
}

function quantity(value: unknown, name: string) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_QUANTITY) {
    throw new ValidationError(`Invalid ${name}`);
  }
  return value;
}

export interface CreateInventoryCountInput extends Actor {
  siteId: string;
  itemVariantId: string;
  countedQuantity: number;
}

export async function listInventoryCounts(actor: Actor, db: PrismaClient) {
  return db.inventoryCount.findMany({
    where: { companyId: actor.companyId, siteId: { in: actor.siteIds } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

export async function createInventoryCount(input: CreateInventoryCountInput, db: PrismaClient) {
  const siteId = requiredString(input.siteId, 'siteId');
  const itemVariantId = requiredString(input.itemVariantId, 'itemVariantId');
  const countedQuantity = quantity(input.countedQuantity, 'countedQuantity');

  if (!input.siteIds.includes(siteId)) throw new NotFoundError();

  return db.$transaction(async tx => {
    const site = await tx.site.findFirst({
      where: { id: siteId, companyId: input.companyId, isActive: true },
      select: { id: true },
    });
    const item = await tx.itemVariant.findFirst({
      where: { id: itemVariantId, companyId: input.companyId, isActive: true },
      select: { id: true },
    });
    if (!site || !item) throw new NotFoundError('Site or item not found');

    const key = { companyId: input.companyId, siteId, itemVariantId };
    await lockStock(tx, key);
    const aggregate = await tx.movement.aggregate({
      where: key,
      _sum: { quantity: true },
    });
    const systemQuantity = aggregate._sum.quantity ?? 0;
    if (!Number.isSafeInteger(systemQuantity) || systemQuantity < 0 || systemQuantity > MAX_QUANTITY) {
      throw new ConflictError('System quantity exceeds supported range');
    }

    return tx.inventoryCount.create({
      data: {
        ...key,
        countedQuantity,
        systemQuantity,
        status: countedQuantity === systemQuantity
          ? InventoryCountStatus.APPROVED
          : InventoryCountStatus.PENDING,
      },
    });
  });
}

export async function approveInventoryCount(id: string, actor: Actor, db: PrismaClient) {
  const countId = requiredString(id, 'id');
  return db.$transaction(async tx => {
    const count = await tx.inventoryCount.findFirst({
      where: {
        id: countId,
        companyId: actor.companyId,
        siteId: { in: actor.siteIds },
      },
    });
    if (!count) throw new NotFoundError('Inventory count not found');
    if (count.status !== InventoryCountStatus.PENDING) {
      throw new ConflictError('Inventory count is not pending');
    }

    const updated = await tx.inventoryCount.updateMany({
      where: {
        id: count.id,
        companyId: actor.companyId,
        siteId: count.siteId,
        status: InventoryCountStatus.PENDING,
      },
      data: { status: InventoryCountStatus.APPROVED },
    });
    if (!updated.count) throw new ConflictError('Inventory count is not pending');

    const key = {
      companyId: count.companyId,
      siteId: count.siteId,
      itemVariantId: count.itemVariantId,
    };
    await lockStock(tx, key);
    const aggregate = await tx.movement.aggregate({
      where: key,
      _sum: { quantity: true },
    });
    const adjustment = count.countedQuantity - count.systemQuantity;
    const balance = (aggregate._sum.quantity ?? 0) + adjustment;
    if (!Number.isSafeInteger(balance) || balance < 0 || balance > MAX_QUANTITY) {
      throw new ConflictError('Count adjustment would create an invalid stock balance');
    }

    const movement = adjustment === 0 ? null : await tx.movement.create({
      data: {
        ...key,
        actorId: actor.actorId,
        quantity: adjustment,
        type: MovementType.ADJUSTMENT,
        reason: 'Inventory count adjustment',
        reference: count.id,
      },
    });
    const inventoryCount = await tx.inventoryCount.findUniqueOrThrow({
      where: { id: count.id },
    });
    return { inventoryCount, movement, balance };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    maxWait: 15000,
    timeout: 15000,
  });
}
