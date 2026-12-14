import type { Request, Response } from 'express';
import { dataLoadService } from './dataLoad.service.js';
import { triggerKashviDataLoad } from '../../workers/dataLoad.worker.js';

export const dataLoadController = {
  async triggerKashviLoad(req: Request, res: Response): Promise<void> {
    const synchronous = Boolean((req.body as { synchronous?: boolean } | undefined)?.synchronous);
    const result = await triggerKashviDataLoad({
      companyId: req.user!.companyId,
      triggeredById: req.user!.employeeId,
      runSynchronously: synchronous,
    });

    res.status(synchronous ? 201 : 202).json({ success: true, data: result });
  },

  async listJobs(req: Request, res: Response): Promise<void> {
    const result = await dataLoadService.listJobs(
      req.user!.companyId,
      req.query as Record<string, string>,
    );
    res.status(200).json({ success: true, ...result });
  },

  async getJobById(req: Request, res: Response): Promise<void> {
    const job = await dataLoadService.getJobById(req.user!.companyId, String(req.params.id));
    res.status(200).json({ success: true, data: job });
  },

  async listJobRows(req: Request, res: Response): Promise<void> {
    const result = await dataLoadService.listJobRows(
      req.user!.companyId,
      String(req.params.id),
      req.query as Record<string, string>,
    );
    res.status(200).json({ success: true, ...result });
  },

  async downloadReport(req: Request, res: Response): Promise<void> {
    const format = (req.query.format as 'csv' | 'json' | undefined) ?? 'csv';
    const jobId = String(req.params.id);
    const report = await dataLoadService.getJobReportContent(
      req.user!.companyId,
      jobId,
      format,
    );

    if (format === 'json') {
      res.status(200).json({ success: true, data: report });
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="kashvi-data-load-report-${jobId}.csv"`,
    );
    res.send(report.csv);
  },

  async listProducts(req: Request, res: Response): Promise<void> {
    const result = await dataLoadService.listProductsWithStock(
      req.user!.companyId,
      req.query as Record<string, string>,
    );
    res.status(200).json({ success: true, ...result });
  },

  async listMovements(req: Request, res: Response): Promise<void> {
    const result = await dataLoadService.listStockMovements(
      req.user!.companyId,
      req.query as Record<string, string>,
    );
    res.status(200).json({ success: true, ...result });
  },
};
