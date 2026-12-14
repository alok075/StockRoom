import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { requirePermission } from '../../middleware/rbac.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { dataLoadController } from './dataLoad.controller.js';
import {
  jobIdParamSchema,
  listDataLoadsQuerySchema,
  listImportRowsQuerySchema,
  listMovementsQuerySchema,
  listProductsQuerySchema,
  reportDownloadQuerySchema,
  triggerDataLoadSchema,
} from './dataLoad.schemas.js';

export const dataLoadRouter = Router();

dataLoadRouter.use(authenticate);

// Data Load job endpoints
dataLoadRouter.post(
  '/data-loads/kashvi',
  requirePermission('data-load:manage'),
  validateRequest({ body: triggerDataLoadSchema }),
  asyncHandler(dataLoadController.triggerKashviLoad),
);

dataLoadRouter.get(
  '/data-loads',
  requirePermission('data-load:view'),
  validateRequest({ query: listDataLoadsQuerySchema }),
  asyncHandler(dataLoadController.listJobs),
);

dataLoadRouter.get(
  '/data-loads/:id',
  requirePermission('data-load:view'),
  validateRequest({ params: jobIdParamSchema }),
  asyncHandler(dataLoadController.getJobById),
);

dataLoadRouter.get(
  '/data-loads/:id/rows',
  requirePermission('data-load:view'),
  validateRequest({ params: jobIdParamSchema, query: listImportRowsQuerySchema }),
  asyncHandler(dataLoadController.listJobRows),
);

dataLoadRouter.get(
  '/data-loads/:id/report',
  requirePermission('data-load:view'),
  validateRequest({ params: jobIdParamSchema, query: reportDownloadQuerySchema }),
  asyncHandler(dataLoadController.downloadReport),
);

// Item Master & Immutable Ledger read endpoints
dataLoadRouter.get(
  '/products',
  requirePermission('items:view', 'stock:view'),
  validateRequest({ query: listProductsQuerySchema }),
  asyncHandler(dataLoadController.listProducts),
);

dataLoadRouter.get(
  '/stock/movements',
  requirePermission('stock:view'),
  validateRequest({ query: listMovementsQuerySchema }),
  asyncHandler(dataLoadController.listMovements),
);
