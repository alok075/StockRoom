import { z } from 'zod';
import { paginationQuerySchema, recordStatusSchema } from './common.validation.js';

export const listEmployeesQuerySchema = paginationQuerySchema.extend({
  companyId: z.string().uuid().optional(),
  siteId: z.string().uuid().optional(),
  roleId: z.string().uuid().optional(),
});

export const createEmployeeSchema = z.object({
  companyId: z.string().uuid().optional(),
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee ID/code is required')
    .max(50)
    .toUpperCase(),
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: z.string().trim().email('Valid email is required').max(150).toLowerCase(),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  roleId: z.string().uuid('Valid roleId is required'),
  siteIds: z.array(z.string().uuid()).min(1, 'Assign at least one site'),
  primarySiteId: z.string().uuid().optional(),
  status: recordStatusSchema.optional(),
});

export const updateEmployeeSchema = z
  .object({
    employeeCode: z.string().trim().min(2).max(50).toUpperCase().optional(),
    fullName: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(150).toLowerCase().optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    password: z.string().min(8).max(128).optional(),
    roleId: z.string().uuid().optional(),
    siteIds: z.array(z.string().uuid()).min(1).optional(),
    primarySiteId: z.string().uuid().optional(),
    status: recordStatusSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required to update',
  });

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
