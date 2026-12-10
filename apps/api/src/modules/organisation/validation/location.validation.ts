import { z } from 'zod';
import { paginationQuerySchema, recordStatusSchema } from './common.validation.js';

export const locationTypeSchema = z.enum([
  'MAIN_STORAGE',
  'DISPLAY_AREA',
  'BACKROOM',
  'DAMAGED_STOCK',
  'TAILORING_AREA',
  'OTHER',
]);

export const listLocationsQuerySchema = paginationQuerySchema.extend({
  companyId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
  type: locationTypeSchema.optional(),
});

export const createLocationSchema = z.object({
  siteId: z.string().uuid('Valid siteId is required'),
  code: z
    .string()
    .trim()
    .min(1, 'Location code is required')
    .max(32, 'Location code cannot exceed 32 characters')
    .toUpperCase(),
  name: z.string().trim().min(2, 'Location name is required').max(150),
  type: locationTypeSchema.default('MAIN_STORAGE'),
  description: z.string().trim().max(500).optional().nullable(),
  status: recordStatusSchema.optional(),
});

export const updateLocationSchema = z
  .object({
    code: z.string().trim().min(1).max(32).toUpperCase().optional(),
    name: z.string().trim().min(2).max(150).optional(),
    type: locationTypeSchema.optional(),
    description: z.string().trim().max(500).optional().nullable(),
    status: recordStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update',
  });

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
