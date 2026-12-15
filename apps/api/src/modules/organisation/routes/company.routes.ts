import { Router } from 'express';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { requirePermission } from '../../../middleware/rbac.middleware.js';
import { validateRequest } from '../../../middleware/validate.middleware.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { companyController } from '../controllers/company.controller.js';
import { uuidParamSchema } from '../validation/common.validation.js';
import {
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema,
} from '../validation/company.validation.js';

export const companyRouter = Router();

companyRouter.use(authenticate);

companyRouter.get(
  '/',
  requirePermission('org:view'),
  validateRequest({ query: listCompaniesQuerySchema }),
  asyncHandler((req, res) => companyController.list(req, res))
);

companyRouter.post(
  '/',
  requirePermission('companies:manage'),
  validateRequest({ body: createCompanySchema }),
  asyncHandler((req, res) => companyController.create(req, res))
);

companyRouter.get(
  '/:id',
  requirePermission('org:view'),
  validateRequest({ params: uuidParamSchema }),
  asyncHandler((req, res) => companyController.getById(req, res))
);

companyRouter.put(
  '/:id',
  requirePermission('companies:manage'),
  validateRequest({ params: uuidParamSchema, body: updateCompanySchema }),
  asyncHandler((req, res) => companyController.update(req, res))
);
