import { Prisma, type PrismaClient } from '@prisma/client';

export type Actor = { companyId: string; actorId: string; siteIds: string[] };
export type StockKey = { siteId: string; itemVariantId: string };
export type Entry = StockKey & {
  type: 'RECEIPT' | 'DISPATCH' | 'ADJUSTMENT';
  quantity: number;
  reason: string;
  locationId?: string;
  reference?: string;
};

export class LedgerError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function scope(actor: Actor) {
  return { companyId: actor.companyId, siteId: { in: actor.siteIds } };
}

export async function lookup(db: Prisma.TransactionClient, actor: Actor, id: string) {
  const row = await db.movement.findFirst({ where: { ...scope(actor), id } });
  if (!row) throw new LedgerError(404, 'Movement not found');
  return row;
}

async function checkStock(db: Prisma.TransactionClient, actor: Actor, key: StockKey, access: 'read' | 'write') {
  const { siteId, itemVariantId } = key;
  const { companyId } = actor;
  if ((access === 'write' && !actor.siteIds.includes(siteId)) ||
      !await db.site.findFirst({ where: { id: siteId, companyId } }) ||
      !await db.itemVariant.findFirst({ where: { id: itemVariantId, companyId } })) {
    throw new LedgerError(404, 'Site or item not found');
  }
  return { companyId, siteId, itemVariantId };
}

async function total(db: Prisma.TransactionClient, where: StockKey & { companyId: string }) {
  const result = await db.movement.aggregate({ where, _sum: { quantity: true } });
  return result._sum.quantity ?? 0;
}

export async function lockStock(
  tx: Prisma.TransactionClient,
  key: StockKey & { companyId: string },
) {
  const lock = JSON.stringify([key.companyId, key.siteId, key.itemVariantId]);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
}

export async function balance(db: Prisma.TransactionClient, actor: Actor, key: StockKey) {
  return total(db, await checkStock(db, actor, key, 'read'));
}

export function record(db: PrismaClient, actor: Actor, input: Entry | { reverse: string; reason: string }) {
  return db.$transaction(async tx => {
    const original = 'reverse' in input ? await lookup(tx, actor, input.reverse) : null;
    if (original?.type === 'REVERSAL') throw new LedgerError(409, 'Cannot reverse a reversal');
    const entry = 'reverse' in input ? {
      siteId: original!.siteId, itemVariantId: original!.itemVariantId,
      locationId: original!.locationId, reference: original!.reference,
      type: 'REVERSAL' as const, reversalOfId: original!.id,
      quantity: -original!.quantity, reason: input.reason,
    } : input;
    const key = await checkStock(tx, actor, entry, 'write');
    if (entry.locationId && !await tx.location.findFirst({
      where: { id: entry.locationId, siteId: key.siteId },
    })) throw new LedgerError(404, 'Location not found');

    // Serialize writers per company/site/SKU. The next statement sees the last commit.
    await lockStock(tx, key);
    if (original && await tx.movement.findUnique({ where: { reversalOfId: original.id } })) {
      throw new LedgerError(409, 'Already reversed');
    }
    const quantity = await total(tx, key) + entry.quantity;
    if (quantity < 0) throw new LedgerError(409, 'Insufficient stock');
    if (!Number.isSafeInteger(quantity)) throw new LedgerError(409, 'Balance exceeds supported range');
    const movement = await tx.movement.create({
      data: { ...entry, ...key, actorId: actor.actorId },
    });
    return { movement, balance: quantity };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 15000, timeout: 15000 });
}
