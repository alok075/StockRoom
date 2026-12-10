import type { Request, Response } from 'express';
import { locationService } from '../services/location.service.js';

export class LocationController {
  async list(req: Request, res: Response): Promise<void> {
    const result = await locationService.list(req.user!, req.query as Record<string, unknown>);
    res.status(200).json({ success: true, ...result });
  }

  async create(req: Request, res: Response): Promise<void> {
    const location = await locationService.create(req.body, req.user!);
    res.status(201).json({ success: true, data: location });
  }

  async update(req: Request, res: Response): Promise<void> {
    const location = await locationService.update(String(req.params.id), req.body, req.user!);
    res.status(200).json({ success: true, data: location });
  }
}

export const locationController = new LocationController();
