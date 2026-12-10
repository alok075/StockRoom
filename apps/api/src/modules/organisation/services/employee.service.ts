import { Prisma, RecordStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AuthenticatedUser } from '../../../types/auth.types.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../utils/errors.js';
import { buildPaginatedResult, getPaginationParams } from '../../../utils/pagination.js';
import { hashPassword } from '../../../utils/password.js';
import type { CreateEmployeeInput, UpdateEmployeeInput } from '../validation/employee.validation.js';

interface ListEmployeesFilter {
  companyId?: string;
  siteId?: string;
  roleId?: string;
  status?: RecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}

const employeeSafeSelect = {
  id: true,
  companyId: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  roleId: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  company: {
    select: { id: true, code: true, name: true },
  },
  role: {
    select: { id: true, code: true, name: true },
  },
  employeeSites: {
    select: {
      isPrimary: true,
      site: {
        select: { id: true, code: true, name: true, type: true, status: true },
      },
    },
  },
} satisfies Prisma.EmployeeSelect;

export class EmployeeService {
  private getCompanyScope(user: AuthenticatedUser, requestedCompanyId?: string): string {
    return user.isSuperAdmin && requestedCompanyId ? requestedCompanyId : user.companyId;
  }

  private async validateRoleAndSites(
    companyId: string,
    roleId: string | undefined,
    siteIds: string[] | undefined,
    user: AuthenticatedUser
  ) {
    if (roleId) {
      const role = await prisma.role.findFirst({
        where: {
          id: roleId,
          status: 'ACTIVE',
          OR: [{ companyId: null }, { companyId }],
        },
        select: { id: true, code: true },
      });

      if (!role) {
        throw new BadRequestError('Invalid or inactive role for this company');
      }

      if (role.code === 'SUPER_ADMIN' && !user.isSuperAdmin) {
        throw new ForbiddenError('Only Super Admin can assign the SUPER_ADMIN role');
      }
    }

    if (siteIds) {
      const uniqueSiteIds = Array.from(new Set(siteIds));
      const sites = await prisma.site.findMany({
        where: {
          id: { in: uniqueSiteIds },
          companyId,
        },
        select: { id: true },
      });

      if (sites.length !== uniqueSiteIds.length) {
        throw new BadRequestError('One or more assigned sites do not belong to this company');
      }
    }
  }

  async list(user: AuthenticatedUser, filter: ListEmployeesFilter) {
    const pagination = getPaginationParams(filter.page, filter.limit);
    const companyId = this.getCompanyScope(user, filter.companyId);

    const where: Prisma.EmployeeWhereInput = {
      companyId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.roleId ? { roleId: filter.roleId } : {}),
      ...(filter.siteId
        ? { employeeSites: { some: { siteId: filter.siteId } } }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { fullName: { contains: filter.search, mode: 'insensitive' } },
              { email: { contains: filter.search, mode: 'insensitive' } },
              { employeeCode: { contains: filter.search, mode: 'insensitive' } },
              { phone: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
        select: employeeSafeSelect,
      }),
      prisma.employee.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async getById(id: string, user: AuthenticatedUser) {
    const employee = await prisma.employee.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
      select: employeeSafeSelect,
    });

    if (!employee) {
      throw new NotFoundError('Not found');
    }

    return employee;
  }

  async create(input: CreateEmployeeInput, user: AuthenticatedUser) {
    const companyId = this.getCompanyScope(user, input.companyId);

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!company) {
      throw new NotFoundError('Company not found');
    }

    await this.validateRoleAndSites(companyId, input.roleId, input.siteIds, user);

    const [duplicateEmail, duplicateCode] = await Promise.all([
      prisma.employee.findUnique({ where: { email: input.email }, select: { id: true } }),
      prisma.employee.findUnique({
        where: { companyId_employeeCode: { companyId, employeeCode: input.employeeCode } },
        select: { id: true },
      }),
    ]);

    if (duplicateEmail) {
      throw new ConflictError(`Employee with email "${input.email}" already exists`);
    }
    if (duplicateCode) {
      throw new ConflictError(
        `Employee with code "${input.employeeCode}" already exists in this company`
      );
    }

    const passwordHash = await hashPassword(input.password);
    const uniqueSiteIds = Array.from(new Set(input.siteIds));
    const primarySiteId =
      input.primarySiteId && uniqueSiteIds.includes(input.primarySiteId)
        ? input.primarySiteId
        : uniqueSiteIds[0];

    return prisma.$transaction(async (tx) => {
      return tx.employee.create({
        data: {
          companyId,
          employeeCode: input.employeeCode,
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          passwordHash,
          roleId: input.roleId,
          status: input.status ?? 'ACTIVE',
          employeeSites: {
            create: uniqueSiteIds.map((siteId) => ({
              companyId,
              siteId,
              isPrimary: siteId === primarySiteId,
            })),
          },
        },
        select: employeeSafeSelect,
      });
    });
  }

  async update(id: string, input: UpdateEmployeeInput, user: AuthenticatedUser) {
    const existing = await prisma.employee.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
    });

    if (!existing) {
      throw new NotFoundError('Not found');
    }

    await this.validateRoleAndSites(existing.companyId, input.roleId, input.siteIds, user);

    if (input.email && input.email !== existing.email) {
      const duplicateEmail = await prisma.employee.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (duplicateEmail) {
        throw new ConflictError(`Employee with email "${input.email}" already exists`);
      }
    }

    if (input.employeeCode && input.employeeCode !== existing.employeeCode) {
      const duplicateCode = await prisma.employee.findUnique({
        where: {
          companyId_employeeCode: {
            companyId: existing.companyId,
            employeeCode: input.employeeCode,
          },
        },
        select: { id: true },
      });
      if (duplicateCode) {
        throw new ConflictError(
          `Employee with code "${input.employeeCode}" already exists in this company`
        );
      }
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;

    return prisma.$transaction(async (tx) => {
      if (input.siteIds) {
        const uniqueSiteIds = Array.from(new Set(input.siteIds));
        const primarySiteId =
          input.primarySiteId && uniqueSiteIds.includes(input.primarySiteId)
            ? input.primarySiteId
            : uniqueSiteIds[0];

        await tx.employeeSite.deleteMany({
          where: { employeeId: existing.id },
        });

        await tx.employeeSite.createMany({
          data: uniqueSiteIds.map((siteId) => ({
            companyId: existing.companyId,
            employeeId: existing.id,
            siteId,
            isPrimary: siteId === primarySiteId,
          })),
        });
      }

      return tx.employee.update({
        where: { id: existing.id },
        data: {
          ...(input.employeeCode ? { employeeCode: input.employeeCode } : {}),
          ...(input.fullName ? { fullName: input.fullName } : {}),
          ...(input.email ? { email: input.email } : {}),
          ...(input.phone ? { phone: input.phone } : {}),
          ...(passwordHash ? { passwordHash } : {}),
          ...(input.roleId ? { roleId: input.roleId } : {}),
          ...(input.status ? { status: input.status } : {}),
        },
        select: employeeSafeSelect,
      });
    });
  }
}

export const employeeService = new EmployeeService();
