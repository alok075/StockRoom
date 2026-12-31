import { accessRouter, permit } from './access.js';
import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { prisma as defaultPrisma } from './db.js';
import { HttpError } from './errors.js';
import { getHealthReport } from './health.js';
import { ledgerRouter } from './ledgerRoutes.js';
import { inventoryCountsRouter } from './routes/inventoryCounts.js';
import { purchaseOrdersRouter } from './routes/purchaseOrders.js';
import { receiptsRouter } from './routes/receipts.js';
import type { StockUpdateHandler } from './realtime.js';

export interface CreateAppOptions {
  onStockUpdated?: StockUpdateHandler;
}

/**
 * Builds the Express application with health, ledger, purchase order, and receipt routes.
 */
export function createApp(
  db: PrismaClient = defaultPrisma,
  options: CreateAppOptions = {}
) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'StockRoom API',
      status: 'running',
      health: '/health',
    });
  });

  async function handleHealth(_req: Request, res: Response): Promise<void> {
    const report = await getHealthReport();
    res.status(200).json(report);
  }

  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);
  app.get('/api/v1/health', handleHealth);

  app.use('/api', accessRouter(db));
  app.use('/api/stock', (req, res, next) => {
    if (req.method !== 'POST') return next();
    return permit('stock:write')(req, res, next);
  }, ledgerRouter(db, options.onStockUpdated));
  app.use('/api/v1/inventory-counts', (req, res, next) => {
    if (req.method !== 'POST') return next();
    return permit('stock:write')(req, res, next);
  }, inventoryCountsRouter(db, options.onStockUpdated));
  app.use('/api/v1/purchase-orders', permit('receiving'), purchaseOrdersRouter(db));
  app.use('/api/v1/receipts', permit('receiving'), receiptsRouter(db, options.onStockUpdated));

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({
          error: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        });
        return;
      }

      if (
        typeof err === 'object' &&
        err !== null &&
        'type' in err &&
        err.type === 'entity.parse.failed'
      ) {
        res.status(400).json({
          error: 'INVALID_JSON',
          message: 'Request body must be valid JSON',
        });
        return;
      }

      console.error(err);
      res.status(500).json({
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Unexpected server error',
      });
    }
  );

  return app;
}
