import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { balance, LedgerError, lookup, record, scope, type Actor, type Entry } from './ledger.js';
import type { StockUpdateHandler } from './realtime.js';

function invalid(field: string): never {
  throw new LedgerError(400, 'Invalid ' + field);
}

function field(value: unknown, name: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500 || value.includes('\0')) invalid(name);
  return value.trim();
}

function stockKey(data: Record<string, unknown>) {
  return { siteId: field(data.siteId, 'siteId'), itemVariantId: field(data.itemVariantId, 'itemVariantId') };
}

function body(req: Request, allowed: string[]): Record<string, unknown> {
  const value = req.body;
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !allowed.includes(k))) invalid('body');
  return value;
}

function parseEntry(req: Request): Entry {
  const data = body(req, ['siteId','itemVariantId','type','quantity','reason','locationId','reference']);
  const { type, quantity } = data;
  if (type !== 'RECEIPT' && type !== 'DISPATCH' && type !== 'ADJUSTMENT') invalid('type');
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || !quantity ||
      Math.abs(quantity) > 2147483647 || (type === 'RECEIPT' && quantity < 0) ||
      (type === 'DISPATCH' && quantity > 0)) invalid('quantity');
  return {
    ...stockKey(data), type, quantity, reason: field(data.reason, 'reason'),
    locationId: data.locationId === undefined ? undefined : field(data.locationId, 'locationId'),
    reference: data.reference === undefined ? undefined : field(data.reference, 'reference'),
  };
}

function page(value: unknown, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || +value < min || +value > max) invalid('pagination');
  return +value;
}

export function ledgerRouter(db: PrismaClient, onStockUpdated?: StockUpdateHandler) {
  const router = Router();
  function handle(action: (req: Request, actor: Actor) => Promise<unknown>, status = 200) {
    return async (req: Request, res: Response) => {
      try {
        const actor: Actor | undefined = res.locals.ledgerActor;
        if (!actor) throw new LedgerError(401, 'Authentication required');
        res.status(status).json(await action(req, actor));
      } catch (error) {
        if (error instanceof LedgerError) res.status(error.status).json({ error: error.message });
        else {
          console.error('Ledger request failed', error);
          res.status(500).json({ error: 'Ledger request failed' });
        }
      }
    };
  }

  router.post('/movements', handle(async (req, actor) => {
    const result = await record(db, actor, parseEntry(req));
    onStockUpdated?.({
      companyId: actor.companyId,
      siteId: result.movement.siteId,
      itemVariantId: result.movement.itemVariantId,
      balance: result.balance,
      movementId: result.movement.id,
    });
    return result;
  }, 201));
  router.post('/movements/:id/reverse', handle(async (req, actor) => {
    const result = await record(db, actor, {
      reverse: field(req.params.id, 'id'), reason: field(body(req, ['reason']).reason, 'reason'),
    });
    onStockUpdated?.({
      companyId: actor.companyId,
      siteId: result.movement.siteId,
      itemVariantId: result.movement.itemVariantId,
      balance: result.balance,
      movementId: result.movement.id,
    });
    return result;
  }, 201));
  router.get('/movements/:id', handle((req, actor) => lookup(db, actor, field(req.params.id, 'id'))));
  router.get('/movements', handle(async (req, actor) => {
    const { siteId, itemVariantId, limit, offset } = req.query;
    return db.movement.findMany({
      where: {
        ...scope(actor),
        AND: {
          siteId: siteId === undefined ? undefined : field(siteId, 'siteId'),
          itemVariantId: itemVariantId === undefined ? undefined : field(itemVariantId, 'itemVariantId'),
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page(limit, 50, 1, 100), skip: page(offset, 0, 0, 2147483647),
    });
  }));
  router.get('/balance', handle(async (req, actor) => {
    const key = stockKey(req.query);
    return { ...key, quantity: await balance(db, actor, key) };
  }));
  return router;
}
