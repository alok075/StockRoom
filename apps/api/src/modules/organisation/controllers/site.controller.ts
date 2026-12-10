import type { Request, Response } from 'express';
import { siteService } from '../services/site.service.js';

export class SiteController {
  async list(req: Request, res: Response): Promise<void> {
    const result = await siteService.list(req.user!, req.query as Record<string, unknown>);
    res.status(200).json({ success: true, ...result });
  }

  async getById(req: Request, res: Response): Promise<void> {
    const site = await siteService.getById(String(req.params.id), req.user!);
    res.status(200).json({ success: true, data: site });
  }

  async create(req: Request, res: Response): Promise<void> {
    const site = await siteService.create(req.body, req.user!);
    res.status(201).json({ success: true, data: site });
  }

  async update(req: Request, res: Response): Promise<void> {
    const site = await siteService.update(String(req.params.id), req.body, req.user!);
    res.status(200).json({ success: true, data: site });
  }
}

export const siteController = new SiteController();
