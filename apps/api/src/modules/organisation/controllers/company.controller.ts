import type { Request, Response } from 'express';
import { companyService } from '../services/company.service.js';

export class CompanyController {
  async list(req: Request, res: Response): Promise<void> {
    const result = await companyService.list(req.user!, req.query as Record<string, unknown>);
    res.status(200).json({ success: true, ...result });
  }

  async getById(req: Request, res: Response): Promise<void> {
    const company = await companyService.getById(String(req.params.id), req.user!);
    res.status(200).json({ success: true, data: company });
  }

  async create(req: Request, res: Response): Promise<void> {
    const company = await companyService.create(req.body, req.user!);
    res.status(201).json({ success: true, data: company });
  }

  async update(req: Request, res: Response): Promise<void> {
    const company = await companyService.update(String(req.params.id), req.body, req.user!);
    res.status(200).json({ success: true, data: company });
  }
}

export const companyController = new CompanyController();
