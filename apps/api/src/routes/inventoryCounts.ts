import type { PrismaClient } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { ValidationError } from '../errors.js';
import {
  approveInventoryCount,
  createInventoryCount,
  listInventoryCounts,
} from '../services/inventoryCounts.js';
import type { StockUpdateHandler } from '../realtime.js';

function countBody(req: Request) {
  const body = req.body;
  const allowed = ['siteId', 'itemVariantId', 'countedQuantity'];
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !allowed.includes(key))) {
    throw new ValidationError('Invalid inventory count body');
  }
  return body;
}

export function inventoryCountsRouter(
  db: PrismaClient,
  onStockUpdated?: StockUpdateHandler
) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      res.json(await listInventoryCounts(res.locals.ledgerActor, db));
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = countBody(req);
      const created = await createInventoryCount({
        ...res.locals.ledgerActor,
        siteId: body.siteId,
        itemVariantId: body.itemVariantId,
        countedQuantity: body.countedQuantity,
      }, db);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/approve', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await approveInventoryCount(id ?? '', res.locals.ledgerActor, db);
      if (result.movement) {
        onStockUpdated?.({
          companyId: result.movement.companyId,
          siteId: result.movement.siteId,
          itemVariantId: result.movement.itemVariantId,
          balance: result.balance,
          movementId: result.movement.id,
        });
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
