import {
  MovementType,
  Prisma,
  PurchaseOrderStatus,
  type PrismaClient,
  type PurchaseOrder,
  type PurchaseOrderLine,
  type Receipt,
  type ReceiptLine,
} from '@prisma/client';
import { prisma as defaultPrisma } from '../db.js';
import {
  ConflictError,
  NotFoundError,
  OverReceiptError,
  ValidationError,
} from '../errors.js';
import { lockStock } from '../ledger.js';

export interface CreatePurchaseOrderLineInput {
  itemVariantId: string;
  orderedQuantity: number;
}

export interface CreatePurchaseOrderInput {
  companyId: string;
  siteIds: string[];
  siteId: string;
  orderNumber: string;
  supplierName: string;
  lines: CreatePurchaseOrderLineInput[];
}

export interface ReceiveLineInput {
  purchaseOrderLineId: string;
  quantity: number;
}

export interface ReceivePurchaseOrderInput {
  companyId: string;
  siteIds: string[];
  purchaseOrderId: string;
  actorId: string;
  supplierChallanNumber?: string;
  season?: string;
  notes?: string;
  lines?: ReceiveLineInput[];
  purchaseOrderLineId?: string;
  quantity?: number;
}

interface LockedPoLineRow {
  id: string;
  purchase_order_id: string;
  item_variant_id: string;
  ordered_quantity: number;
  received_quantity: number;
}

export interface FormattedPurchaseOrderLine extends PurchaseOrderLine {
  openQuantity: number;
}

export interface FormattedPurchaseOrder extends PurchaseOrder {
  lines: FormattedPurchaseOrderLine[];
  orderedTotal: number;
  receivedTotal: number;
  openTotal: number;
  receipts?: Array<Receipt & { lines: ReceiptLine[] }>;
}

function assertPositiveInteger(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new ValidationError(`${fieldName} must be a positive integer`);
  }
  return value;
}

function assertNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${fieldName} is required`);
  }
  return value.trim();
}

/**
 * Adds derived openQuantity fields to purchase order lines and order totals.
 */
export function formatPurchaseOrder(
  po: PurchaseOrder & {
    lines: PurchaseOrderLine[];
    receipts?: Array<Receipt & { lines: ReceiptLine[] }>;
  }
): FormattedPurchaseOrder {
  const formattedLines = po.lines.map((line) => ({
    ...line,
    openQuantity: line.orderedQuantity - line.receivedQuantity,
  }));

  const orderedTotal = formattedLines.reduce((sum, l) => sum + l.orderedQuantity, 0);
  const receivedTotal = formattedLines.reduce((sum, l) => sum + l.receivedQuantity, 0);

  return {
    ...po,
    lines: formattedLines,
    orderedTotal,
    receivedTotal,
    openTotal: orderedTotal - receivedTotal,
  };
}

/**
 * Creates a purchase order and its line items within a company-scoped transaction.
 */
export async function createPurchaseOrder(
  input: CreatePurchaseOrderInput,
  db: PrismaClient = defaultPrisma
): Promise<FormattedPurchaseOrder> {
  const companyId = assertNonEmptyString(input.companyId, 'companyId');
  const siteId = assertNonEmptyString(input.siteId, 'siteId');
  const orderNumber = assertNonEmptyString(input.orderNumber, 'orderNumber');
  const supplierName = assertNonEmptyString(input.supplierName, 'supplierName');

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new ValidationError('At least one purchase order line is required');
  }

  const normalizedLines = input.lines.map((line, idx) => ({
    itemVariantId: assertNonEmptyString(
      line?.itemVariantId,
      `lines[${idx}].itemVariantId`
    ),
    orderedQuantity: assertPositiveInteger(
      line?.orderedQuantity,
      `lines[${idx}].orderedQuantity`
    ),
  }));

  if (!input.siteIds.includes(siteId)) throw new NotFoundError();
  const site = await db.site.findFirst({
    where: { id: siteId, companyId, isActive: true },
    select: { id: true },
  });
  if (!site) {
    throw new NotFoundError('Site not found');
  }

  const uniqueVariantIds = [...new Set(normalizedLines.map((l) => l.itemVariantId))];
  const variants = await db.itemVariant.findMany({
    where: { companyId, id: { in: uniqueVariantIds } },
    select: { id: true },
  });
  if (variants.length !== uniqueVariantIds.length) {
    throw new NotFoundError('One or more item variants were not found');
  }

  try {
    const created = await db.purchaseOrder.create({
      data: {
        companyId,
        siteId,
        orderNumber,
        supplierName,
        status: PurchaseOrderStatus.OPEN,
        lines: {
          create: normalizedLines.map((line) => ({
            companyId,
            itemVariantId: line.itemVariantId,
            orderedQuantity: line.orderedQuantity,
            receivedQuantity: 0,
          })),
        },
      },
      include: {
        lines: { where: { companyId }, orderBy: { createdAt: 'asc' } },
      },
    });

    return formatPurchaseOrder(created);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new ConflictError(
        `Purchase order ${orderNumber} already exists for this company`
      );
    }
    throw err;
  }
}

/**
 * Retrieves a purchase order with line open quantities and recorded receipts.
 */
export async function getPurchaseOrderById(
  id: string,
  companyId: string,
  siteIds: string[],
  db: PrismaClient = defaultPrisma
): Promise<FormattedPurchaseOrder> {
  const poId = assertNonEmptyString(id, 'id');

  const po = await db.purchaseOrder.findFirst({
    where: { id: poId, companyId, siteId: { in: siteIds }, site: { companyId } },
    include: {
      lines: { where: { companyId }, orderBy: { createdAt: 'asc' } },
      receipts: {
        where: { companyId },
        orderBy: { receivedAt: 'asc' },
        include: { lines: { where: { companyId }, orderBy: { createdAt: 'asc' } } },
      },
    },
  });

  if (!po) {
    throw new NotFoundError('Purchase order not found');
  }

  return formatPurchaseOrder(po);
}

function normalizeReceiptLines(input: ReceivePurchaseOrderInput): ReceiveLineInput[] {
  const rawLines =
    Array.isArray(input.lines) && input.lines.length > 0
      ? input.lines
      : input.purchaseOrderLineId !== undefined
        ? [
            {
              purchaseOrderLineId: input.purchaseOrderLineId,
              quantity: input.quantity as number,
            },
          ]
        : null;

  if (!rawLines || rawLines.length === 0) {
    throw new ValidationError('At least one receipt line is required');
  }

  const aggregated = new Map<string, number>();
  for (let i = 0; i < rawLines.length; i += 1) {
    const lineId = assertNonEmptyString(
      rawLines[i]?.purchaseOrderLineId,
      `lines[${i}].purchaseOrderLineId`
    );
    const qty = assertPositiveInteger(rawLines[i]?.quantity, `lines[${i}].quantity`);
    aggregated.set(lineId, (aggregated.get(lineId) ?? 0) + qty);
  }

  return Array.from(aggregated.entries()).map(([purchaseOrderLineId, quantity]) => ({
    purchaseOrderLineId,
    quantity,
  }));
}

/**
 * Records a partial or full receipt against a purchase order atomically.
 * Rejects any line receipt that would push receivedQuantity past orderedQuantity.
 */
export async function receiveAgainstPurchaseOrder(
  input: ReceivePurchaseOrderInput,
  db: PrismaClient = defaultPrisma
): Promise<{
  receipt: Receipt & { lines: ReceiptLine[] };
  purchaseOrder: FormattedPurchaseOrder;
}> {
  const purchaseOrderId = assertNonEmptyString(
    input.purchaseOrderId,
    'purchaseOrderId'
  );
  const companyId = assertNonEmptyString(input.companyId, 'companyId');
  const requestedLines = normalizeReceiptLines(input);
  const sortedLineIds = requestedLines
    .map((l) => l.purchaseOrderLineId)
    .sort((a, b) => a.localeCompare(b));

  return db.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findFirst({
      where: { id: purchaseOrderId, companyId, siteId: { in: input.siteIds }, site: { companyId, isActive: true } },
    });

    if (!po) {
      throw new NotFoundError('Purchase order not found');
    }

    if (po.status === PurchaseOrderStatus.CANCELLED) {
      throw new ValidationError('Cannot receive against a cancelled purchase order');
    }

    // Lock target PO lines in deterministic order to prevent concurrent over-receipts.
    const lockedRows = await tx.$queryRaw<LockedPoLineRow[]>(
      Prisma.sql`
        SELECT id, purchase_order_id, item_variant_id, ordered_quantity, received_quantity
        FROM purchase_order_lines
        WHERE company_id = ${companyId} AND purchase_order_id = ${po.id} AND id IN (${Prisma.join(sortedLineIds)})
        ORDER BY id
        FOR UPDATE
      `
    );

    const lockedById = new Map(lockedRows.map((row) => [row.id, row]));

    for (const reqLine of requestedLines) {
      const row = lockedById.get(reqLine.purchaseOrderLineId);
      if (!row || row.purchase_order_id !== po.id) {
        throw new NotFoundError(
          `Purchase order line ${reqLine.purchaseOrderLineId} not found`
        );
      }

      const openQuantity = row.ordered_quantity - row.received_quantity;
      if (reqLine.quantity > openQuantity) {
        throw new OverReceiptError(
          `Cannot receive ${reqLine.quantity} units for line ${row.id}; only ${openQuantity} of ${row.ordered_quantity} remaining`,
          {
            purchaseOrderLineId: row.id,
            orderedQuantity: row.ordered_quantity,
            receivedQuantity: row.received_quantity,
            openQuantity,
            attemptedQuantity: reqLine.quantity,
          }
        );
      }
    }

    const itemVariantIds = [...new Set(
      requestedLines.map(line => lockedById.get(line.purchaseOrderLineId)!.item_variant_id)
    )].sort();
    for (const itemVariantId of itemVariantIds) {
      await lockStock(tx, { companyId, siteId: po.siteId, itemVariantId });
    }

    const receipt = await tx.receipt.create({
      data: {
        companyId: po.companyId,
        purchaseOrderId: po.id,
        siteId: po.siteId,
        supplierChallanNumber: input.supplierChallanNumber?.trim() || null,
        season: input.season?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });

    const createdReceiptLines: ReceiptLine[] = [];

    for (const reqLine of requestedLines) {
      const row = lockedById.get(reqLine.purchaseOrderLineId)!;

      await tx.purchaseOrderLine.update({
        where: { id: row.id, companyId },
        data: {
          receivedQuantity: { increment: reqLine.quantity },
        },
      });

      const receiptLine = await tx.receiptLine.create({
        data: {
          companyId: po.companyId,
          receiptId: receipt.id,
          purchaseOrderLineId: row.id,
          itemVariantId: row.item_variant_id,
          quantity: reqLine.quantity,
        },
      });
      createdReceiptLines.push(receiptLine);

      await tx.movement.create({
        data: {
          companyId: po.companyId,
          siteId: po.siteId,
          itemVariantId: row.item_variant_id,
          actorId: input.actorId,
          quantity: reqLine.quantity,
          type: MovementType.RECEIPT,
          reason: `PO ${po.orderNumber} receipt`,
          reference: receipt.id,
        },
      });
    }

    const allLines = await tx.purchaseOrderLine.findMany({
      where: { purchaseOrderId: po.id, companyId },
      orderBy: { createdAt: 'asc' },
    });

    const allReceived = allLines.every(
      (line) => line.receivedQuantity === line.orderedQuantity
    );
    const anyReceived = allLines.some((line) => line.receivedQuantity > 0);
    const nextStatus = allReceived
      ? PurchaseOrderStatus.RECEIVED
      : anyReceived
        ? PurchaseOrderStatus.PARTIALLY_RECEIVED
        : PurchaseOrderStatus.OPEN;

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id, companyId },
      data: { status: nextStatus },
      include: {
        lines: { where: { companyId }, orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      receipt: {
        ...receipt,
        lines: createdReceiptLines,
      },
      purchaseOrder: formatPurchaseOrder(updatedPo),
    };
  });
}
