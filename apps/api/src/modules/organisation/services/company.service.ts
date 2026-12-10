import { Prisma, RecordStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AuthenticatedUser } from '../../../types/auth.types.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../utils/errors.js';
import { buildPaginatedResult, getPaginationParams } from '../../../utils/pagination.js';
import type { CreateCompanyInput, UpdateCompanyInput } from '../validation/company.validation.js';

interface ListCompaniesFilter {
  page?: number;
  limit?: number;
  search?: string;
  status?: RecordStatus;
}

export class CompanyService {
  async list(user: AuthenticatedUser, filter: ListCompaniesFilter) {
    const pagination = getPaginationParams(filter.page, filter.limit);

    const where: Prisma.CompanyWhereInput = {
      ...(user.isSuperAdmin ? {} : { id: user.companyId }),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { code: { contains: filter.search, mode: 'insensitive' } },
              { city: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.company.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { sites: true, employees: true },
          },
        },
      }),
      prisma.company.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async getById(id: string, user: AuthenticatedUser) {
    if (!user.isSuperAdmin && id !== user.companyId) {
      throw new NotFoundError('Not found');
    }

    const company = await prisma.company.findUnique({
      where: { id },
      include: {
        _count: {
          select: { sites: true, employees: true, locations: true },
        },
      },
    });

    if (!company) {
      throw new NotFoundError('Not found');
    }

    return company;
  }

  async create(input: CreateCompanyInput, user: AuthenticatedUser) {
    if (!user.isSuperAdmin) {
      throw new ForbiddenError('Only Super Admin can create companies');
    }

    const existing = await prisma.company.findUnique({
      where: { code: input.code },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(`Company with code "${input.code}" already exists`);
    }

    return prisma.company.create({
      data: {
        code: input.code,
        name: input.name,
        gstin: input.gstin ?? null,
        address: input.address ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        postalCode: input.postalCode ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        status: input.status ?? 'ACTIVE',
      },
    });
  }

  async update(id: string, input: UpdateCompanyInput, user: AuthenticatedUser) {
    if (!user.isSuperAdmin && id !== user.companyId) {
      throw new NotFoundError('Not found');
    }

    const existing = await prisma.company.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Not found');
    }

    if (input.code && input.code !== existing.code) {
      const duplicate = await prisma.company.findUnique({
        where: { code: input.code },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictError(`Company with code "${input.code}" already exists`);
      }
    }

    return prisma.company.update({
      where: { id },
      data: input,
    });
  }
}

export const companyService = new CompanyService();
