import { z } from 'zod';

export const triggerDataLoadSchema = z.object({
  synchronous: z.boolean().optional(),
});

export const listDataLoadsQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  status: z.enum(['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED']).optional(),
});

export const listImportRowsQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  outcome: z.enum(['LOADED', 'CORRECTED', 'SKIPPED']).optional(),
  search: z.string().optional(),
});

export const jobIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const reportDownloadQuerySchema = z.object({
  format: z.enum(['csv', 'json']).default('csv'),
});

export const listProductsQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
});

export const listMovementsQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  productId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
});
