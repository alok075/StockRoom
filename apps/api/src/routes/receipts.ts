import type { PrismaClient } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  receiveAgainstPurchaseOrder,
  type ReceivePurchaseOrderInput,
} from '../services/receiving.js';
import type { StockUpdateHandler } from '../realtime.js';

export function receiptsRouter(db: PrismaClient, onStockUpdated?: StockUpdateHandler) {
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
        if (onStockUpdated) {
          const variantIds = new Set(
            result.receipt.lines.map((line) => line.itemVariantId)
          );
          for (const itemVariantId of variantIds) {
            onStockUpdated({
              companyId: result.receipt.companyId,
              siteId: result.receipt.siteId,
              itemVariantId,
            });
          }
        }
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
