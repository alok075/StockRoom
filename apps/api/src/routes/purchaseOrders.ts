import type { PrismaClient } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPurchaseOrder,
  getPurchaseOrderById,
  type CreatePurchaseOrderInput,
} from '../services/receiving.js';

export function purchaseOrdersRouter(db: PrismaClient) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const { companyId, siteIds } = res.locals.ledgerActor;
      res.json(await db.purchaseOrder.findMany({
        where: { companyId, siteId: { in: siteIds }, site: { companyId } },
        select: { id: true, orderNumber: true, supplierName: true, status: true, siteId: true },
        orderBy: { createdAt: 'desc' },
      }));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Partial<CreatePurchaseOrderInput>;
        const { companyId, siteIds } = res.locals.ledgerActor;
        const created = await createPurchaseOrder(
          {
            companyId, siteIds,
            siteId: body.siteId ?? '',
            orderNumber: body.orderNumber ?? '',
            supplierName: body.supplierName ?? '',
            lines: body.lines ?? [],
          },
          db
        );
        res.status(201).json(created);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const idParam = Array.isArray(req.params.id)
          ? req.params.id[0]
          : req.params.id;
        const po = await getPurchaseOrderById(
          idParam ?? '',
          res.locals.ledgerActor.companyId,
          res.locals.ledgerActor.siteIds,
          db
        );
        res.status(200).json(po);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
