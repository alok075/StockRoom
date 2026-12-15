import { Router } from 'express';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { requirePermission } from '../../../middleware/rbac.middleware.js';
import { validateRequest } from '../../../middleware/validate.middleware.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { roleController } from '../controllers/role.controller.js';
import { uuidParamSchema } from '../validation/common.validation.js';
import {
  createRoleSchema,
  listRolesQuerySchema,
  updateRoleSchema,
} from '../validation/role.validation.js';

export const roleRouter = Router();

roleRouter.use(authenticate);

roleRouter.get(
  '/permissions',
  requirePermission('org:view', 'roles:assign'),
  asyncHandler((req, res) => roleController.listPermissions(req, res))
);

roleRouter.get(
  '/',
  requirePermission('org:view', 'roles:assign'),
  validateRequest({ query: listRolesQuerySchema }),
  asyncHandler((req, res) => roleController.list(req, res))
);

roleRouter.post(
  '/',
  requirePermission('roles:assign'),
  validateRequest({ body: createRoleSchema }),
  asyncHandler((req, res) => roleController.create(req, res))
);

roleRouter.put(
  '/:id',
  requirePermission('roles:assign'),
  validateRequest({ params: uuidParamSchema, body: updateRoleSchema }),
  asyncHandler((req, res) => roleController.update(req, res))
);
