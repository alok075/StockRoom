import type { PrismaClient } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  createPurchaseOrder,
  getPurchaseOrderById,
  type CreatePurchaseOrderInput,
} from '../services/receiving.js';

function extractOptionalCompanyId(req: Request): string | undefined {
  const fromQuery = req.query.companyId;
  if (typeof fromQuery === 'string' && fromQuery.trim().length > 0) {
    return fromQuery.trim();
  }
  const fromHeader = req.header('x-company-id');
  if (typeof fromHeader === 'string' && fromHeader.trim().length > 0) {
    return fromHeader.trim();
  }
  return undefined;
}

export function purchaseOrdersRouter(db: PrismaClient) {
  const router = Router();

  router.post(
    '/',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Partial<CreatePurchaseOrderInput>;
        const companyId = body.companyId ?? extractOptionalCompanyId(req) ?? '';
        const created = await createPurchaseOrder(
          {
            companyId,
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
          extractOptionalCompanyId(req),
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
