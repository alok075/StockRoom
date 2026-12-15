import { Router } from 'express';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { requirePermission } from '../../../middleware/rbac.middleware.js';
import { validateRequest } from '../../../middleware/validate.middleware.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { locationController } from '../controllers/location.controller.js';
import { uuidParamSchema } from '../validation/common.validation.js';
import {
  createLocationSchema,
  listLocationsQuerySchema,
  updateLocationSchema,
} from '../validation/location.validation.js';

export const locationRouter = Router();

locationRouter.use(authenticate);

locationRouter.get(
  '/',
  requirePermission('org:view'),
  validateRequest({ query: listLocationsQuerySchema }),
  asyncHandler((req, res) => locationController.list(req, res))
);

locationRouter.post(
  '/',
  requirePermission('sites:manage', 'locations:manage'),
  validateRequest({ body: createLocationSchema }),
  asyncHandler((req, res) => locationController.create(req, res))
);

locationRouter.put(
  '/:id',
  requirePermission('sites:manage', 'locations:manage'),
  validateRequest({ params: uuidParamSchema, body: updateLocationSchema }),
  asyncHandler((req, res) => locationController.update(req, res))
);
