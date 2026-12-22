import type { PrismaClient } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  receiveAgainstPurchaseOrder,
  type ReceivePurchaseOrderInput,
} from '../services/receiving.js';

export function receiptsRouter(db: PrismaClient) {
  const router = Router();

  router.post(
    '/',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Partial<ReceivePurchaseOrderInput>;
        const result = await receiveAgainstPurchaseOrder(
          {
            ...body,
            ...res.locals.ledgerActor,
            purchaseOrderId: body.purchaseOrderId ?? '',
          },
          db
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
