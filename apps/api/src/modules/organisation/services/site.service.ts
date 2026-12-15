import { Prisma, RecordStatus, SiteType } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AuthenticatedUser } from '../../../types/auth.types.js';
import { ConflictError, NotFoundError } from '../../../utils/errors.js';
import { buildPaginatedResult, getPaginationParams } from '../../../utils/pagination.js';
import type { CreateSiteInput, UpdateSiteInput } from '../validation/site.validation.js';

interface ListSitesFilter {
  companyId?: string;
  type?: SiteType;
  status?: RecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export class SiteService {
  private getCompanyScope(user: AuthenticatedUser, requestedCompanyId?: string): string {
    return user.isSuperAdmin && requestedCompanyId ? requestedCompanyId : user.companyId;
  }

  async list(user: AuthenticatedUser, filter: ListSitesFilter) {
    const pagination = getPaginationParams(filter.page, filter.limit);
    const companyId = this.getCompanyScope(user, filter.companyId);

    const where: Prisma.SiteWhereInput = {
      companyId,
      ...(filter.type ? { type: filter.type } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { code: { contains: filter.search, mode: 'insensitive' } },
              { address: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.site.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [{ type: 'asc' }, { code: 'asc' }],
        include: {
          company: { select: { id: true, code: true, name: true } },
          _count: { select: { locations: true, employeeSites: true } },
        },
      }),
      prisma.site.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async getById(id: string, user: AuthenticatedUser) {
    const site = await prisma.site.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
      include: {
        company: { select: { id: true, code: true, name: true } },
        locations: { orderBy: { code: 'asc' } },
        _count: { select: { employeeSites: true } },
      },
    });

    if (!site) {
      throw new NotFoundError('Not found');
    }

    return site;
  }

  async create(input: CreateSiteInput, user: AuthenticatedUser) {
    const companyId = this.getCompanyScope(user, input.companyId);

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });
    if (!company) {
      throw new NotFoundError('Company not found');
    }

    const existing = await prisma.site.findUnique({
      where: {
        companyId_code: {
          companyId,
          code: input.code,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(`Site with code "${input.code}" already exists in this company`);
    }

    return prisma.site.create({
      data: {
        companyId,
        code: input.code,
        name: input.name,
        type: input.type,
        address: input.address ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        status: input.status ?? 'ACTIVE',
      },
      include: {
        company: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async update(id: string, input: UpdateSiteInput, user: AuthenticatedUser) {
    const existing = await prisma.site.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
    });

    if (!existing) {
      throw new NotFoundError('Not found');
    }

    if (input.code && input.code !== existing.code) {
      const duplicate = await prisma.site.findUnique({
        where: {
          companyId_code: {
            companyId: existing.companyId,
            code: input.code,
          },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ConflictError(`Site with code "${input.code}" already exists in this company`);
      }
    }

    return prisma.site.update({
      where: { id: existing.id },
      data: input,
      include: {
        company: { select: { id: true, code: true, name: true } },
      },
    });
  }
}

export const siteService = new SiteService();
