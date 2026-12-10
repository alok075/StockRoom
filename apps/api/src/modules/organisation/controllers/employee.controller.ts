import type { Request, Response } from 'express';
import { employeeService } from '../services/employee.service.js';

export class EmployeeController {
  async list(req: Request, res: Response): Promise<void> {
    const result = await employeeService.list(req.user!, req.query as Record<string, unknown>);
    res.status(200).json({ success: true, ...result });
  }

  async getById(req: Request, res: Response): Promise<void> {
    const employee = await employeeService.getById(String(req.params.id), req.user!);
    res.status(200).json({ success: true, data: employee });
  }

  async create(req: Request, res: Response): Promise<void> {
    const employee = await employeeService.create(req.body, req.user!);
    res.status(201).json({ success: true, data: employee });
  }

  async update(req: Request, res: Response): Promise<void> {
    const employee = await employeeService.update(String(req.params.id), req.body, req.user!);
    res.status(200).json({ success: true, data: employee });
  }
}

export const employeeController = new EmployeeController();
