import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authController } from './auth.controller.js';
import { loginSchema } from './auth.validation.js';

export const authRouter = Router();

authRouter.post(
  '/login',
  validateRequest({ body: loginSchema }),
  asyncHandler((req, res) => authController.login(req, res))
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler((req, res) => authController.me(req, res))
);
