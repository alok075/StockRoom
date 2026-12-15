import { z } from 'zod';
import { paginationQuerySchema, recordStatusSchema } from './common.validation.js';

export const listRolesQuerySchema = paginationQuerySchema.extend({
  companyId: z.string().uuid().optional(),
});

export const createRoleSchema = z.object({
  companyId: z.string().uuid().optional().nullable(),
  code: z
    .string()
    .trim()
    .min(2, 'Role code is required')
    .max(64)
    .toUpperCase(),
  name: z.string().trim().min(2, 'Role name is required').max(100),
  description: z.string().trim().max(500).optional().nullable(),
  permissionIds: z.array(z.string().uuid()).optional(),
  permissionCodes: z.array(z.string().trim().min(1)).optional(),
  status: recordStatusSchema.optional(),
});

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    permissionIds: z.array(z.string().uuid()).optional(),
    permissionCodes: z.array(z.string().trim().min(1)).optional(),
    status: recordStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update',
  });

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
