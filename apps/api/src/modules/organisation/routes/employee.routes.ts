import { Router } from 'express';
import { authenticate } from '../../../middleware/auth.middleware.js';
import { requirePermission } from '../../../middleware/rbac.middleware.js';
import { validateRequest } from '../../../middleware/validate.middleware.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { employeeController } from '../controllers/employee.controller.js';
import { uuidParamSchema } from '../validation/common.validation.js';
import {
  createEmployeeSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from '../validation/employee.validation.js';

export const employeeRouter = Router();

employeeRouter.use(authenticate);

employeeRouter.get(
  '/',
  requirePermission('org:view', 'employees:manage'),
  validateRequest({ query: listEmployeesQuerySchema }),
  asyncHandler((req, res) => employeeController.list(req, res))
);

employeeRouter.post(
  '/',
  requirePermission('employees:manage'),
  validateRequest({ body: createEmployeeSchema }),
  asyncHandler((req, res) => employeeController.create(req, res))
);

employeeRouter.get(
  '/:id',
  requirePermission('org:view', 'employees:manage'),
  validateRequest({ params: uuidParamSchema }),
  asyncHandler((req, res) => employeeController.getById(req, res))
);

employeeRouter.put(
  '/:id',
  requirePermission('employees:manage'),
  validateRequest({ params: uuidParamSchema, body: updateEmployeeSchema }),
  asyncHandler((req, res) => employeeController.update(req, res))
);
