import type { Request, Response } from 'express';
import { roleService } from '../services/role.service.js';

export class RoleController {
  async listPermissions(_req: Request, res: Response): Promise<void> {
    const permissions = await roleService.listPermissions();
    res.status(200).json({ success: true, data: permissions });
  }

  async list(req: Request, res: Response): Promise<void> {
    const result = await roleService.list(req.user!, req.query as Record<string, unknown>);
    res.status(200).json({ success: true, ...result });
  }

  async create(req: Request, res: Response): Promise<void> {
    const role = await roleService.create(req.body, req.user!);
    res.status(201).json({ success: true, data: role });
  }

  async update(req: Request, res: Response): Promise<void> {
    const role = await roleService.update(String(req.params.id), req.body, req.user!);
    res.status(200).json({ success: true, data: role });
  }
}

export const roleController = new RoleController();
