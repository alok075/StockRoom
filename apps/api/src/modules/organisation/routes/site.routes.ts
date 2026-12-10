import { Router } from 'express';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { requirePermission } from '../../../middleware/rbac.middleware.js';
import { validateRequest } from '../../../middleware/validate.middleware.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { siteController } from '../controllers/site.controller.js';
import { uuidParamSchema } from '../validation/common.validation.js';
import {
  createSiteSchema,
  listSitesQuerySchema,
  updateSiteSchema,
} from '../validation/site.validation.js';

export const siteRouter = Router();

siteRouter.use(authenticate);

siteRouter.get(
  '/',
  requirePermission('org:view'),
  validateRequest({ query: listSitesQuerySchema }),
  asyncHandler((req, res) => siteController.list(req, res))
);

siteRouter.post(
  '/',
  requirePermission('sites:manage'),
  validateRequest({ body: createSiteSchema }),
  asyncHandler((req, res) => siteController.create(req, res))
);

siteRouter.get(
  '/:id',
  requirePermission('org:view'),
  validateRequest({ params: uuidParamSchema }),
  asyncHandler((req, res) => siteController.getById(req, res))
);

siteRouter.put(
  '/:id',
  requirePermission('sites:manage'),
  validateRequest({ params: uuidParamSchema, body: updateSiteSchema }),
  asyncHandler((req, res) => siteController.update(req, res))
);
