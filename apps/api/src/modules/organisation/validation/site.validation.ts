import { z } from 'zod';
import { paginationQuerySchema, recordStatusSchema } from './common.validation.js';

export const siteTypeSchema = z.enum(['STORE', 'OUTLET', 'GODOWN']);

export const listSitesQuerySchema = paginationQuerySchema.extend({
  companyId: z.string().uuid().optional(),
  type: siteTypeSchema.optional(),
});

export const createSiteSchema = z.object({
  companyId: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .min(1, 'Site code is required')
    .max(32, 'Site code cannot exceed 32 characters')
    .toUpperCase(),
  name: z.string().trim().min(2, 'Site name is required').max(150),
  type: siteTypeSchema,
  address: z.string().trim().max(1000).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email('Valid email is required').max(150).optional().nullable(),
  status: recordStatusSchema.optional(),
});

export const updateSiteSchema = z
  .object({
    code: z.string().trim().min(1).max(32).toUpperCase().optional(),
    name: z.string().trim().min(2).max(150).optional(),
    type: siteTypeSchema.optional(),
    address: z.string().trim().max(1000).optional().nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    email: z.string().trim().email().max(150).optional().nullable(),
    status: recordStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update',
  });

export type CreateSiteInput = z.infer<typeof createSiteSchema>;
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;
