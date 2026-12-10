import { z } from 'zod';
import { paginationQuerySchema, recordStatusSchema } from './common.validation.js';

export const listCompaniesQuerySchema = paginationQuerySchema;

export const createCompanySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Company code must be at least 2 characters')
    .max(32, 'Company code cannot exceed 32 characters')
    .toUpperCase(),
  name: z.string().trim().min(2, 'Company name is required').max(200),
  gstin: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email('Valid email is required').max(150).optional().nullable(),
  status: recordStatusSchema.optional(),
});

export const updateCompanySchema = createCompanySchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field is required to update' }
);

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
