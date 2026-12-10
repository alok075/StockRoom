import { LocationType, Prisma, RecordStatus } from '@prisma/client';
import { prisma } from '../../../config/prisma.js';
import type { AuthenticatedUser } from '../../../types/auth.types.js';
import { ConflictError, NotFoundError } from '../../../utils/errors.js';
import { buildPaginatedResult, getPaginationParams } from '../../../utils/pagination.js';
import type { CreateLocationInput, UpdateLocationInput } from '../validation/location.validation.js';

interface ListLocationsFilter {
  companyId?: string;
  siteId?: string;
  type?: LocationType;
  status?: RecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export class LocationService {
  async list(user: AuthenticatedUser, filter: ListLocationsFilter) {
    const pagination = getPaginationParams(filter.page, filter.limit);
    const companyId =
      user.isSuperAdmin && filter.companyId ? filter.companyId : user.companyId;

    if (filter.siteId) {
      const site = await prisma.site.findFirst({
        where: {
          id: filter.siteId,
          ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
        },
        select: { id: true },
      });
      if (!site) {
        throw new NotFoundError('Not found');
      }
    }

    const where: Prisma.LocationWhereInput = {
      ...(user.isSuperAdmin && !filter.companyId ? {} : { companyId }),
      ...(filter.siteId ? { siteId: filter.siteId } : {}),
      ...(filter.type ? { type: filter.type } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { code: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.location.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [{ site: { code: 'asc' } }, { code: 'asc' }],
        include: {
          site: { select: { id: true, code: true, name: true, type: true } },
        },
      }),
      prisma.location.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async create(input: CreateLocationInput, user: AuthenticatedUser) {
    const site = await prisma.site.findFirst({
      where: {
        id: input.siteId,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
      select: { id: true, companyId: true },
    });

    if (!site) {
      throw new NotFoundError('Not found');
    }

    const existing = await prisma.location.findUnique({
      where: {
        siteId_code: {
          siteId: site.id,
          code: input.code,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(`Location with code "${input.code}" already exists in this site`);
    }

    return prisma.location.create({
      data: {
        companyId: site.companyId,
        siteId: site.id,
        code: input.code,
        name: input.name,
        type: input.type,
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
      },
      include: {
        site: { select: { id: true, code: true, name: true, type: true } },
      },
    });
  }

  async update(id: string, input: UpdateLocationInput, user: AuthenticatedUser) {
    const existing = await prisma.location.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin ? {} : { companyId: user.companyId }),
      },
    });

    if (!existing) {
      throw new NotFoundError('Not found');
    }

    if (input.code && input.code !== existing.code) {
      const duplicate = await prisma.location.findUnique({
        where: {
          siteId_code: {
            siteId: existing.siteId,
            code: input.code,
          },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ConflictError(`Location with code "${input.code}" already exists in this site`);
      }
    }

    return prisma.location.update({
      where: { id: existing.id },
      data: input,
      include: {
        site: { select: { id: true, code: true, name: true, type: true } },
      },
    });
  }
}

export const locationService = new LocationService();
