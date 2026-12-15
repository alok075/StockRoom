import type { Request, Response } from 'express';
import { authService } from './auth.service.js';

export class AuthController {
  async login(req: Request, res: Response): Promise<void> {
    const result = await authService.login(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  }

  async me(req: Request, res: Response): Promise<void> {
    const result = await authService.getMe(req.user!.employeeId);
    res.status(200).json({
      success: true,
      data: result,
    });
  }
}

export const authController = new AuthController();
