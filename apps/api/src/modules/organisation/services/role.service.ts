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
import type { CreateRoleInput, UpdateRoleInput } from '../validation/role.validation.js';

interface ListRolesFilter {
  companyId?: string;
  status?: RecordStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export class RoleService {
  private async resolvePermissionIds(
    permissionIds?: string[],
    permissionCodes?: string[]
  ): Promise<string[]> {
    const resolved = new Set<string>();

    if (permissionIds && permissionIds.length > 0) {
      const found = await prisma.permission.findMany({
        where: { id: { in: permissionIds } },
        select: { id: true },
      });
      if (found.length !== permissionIds.length) {
        throw new BadRequestError('One or more permission IDs are invalid');
      }
      found.forEach((p) => resolved.add(p.id));
    }

    if (permissionCodes && permissionCodes.length > 0) {
      const found = await prisma.permission.findMany({
        where: { code: { in: permissionCodes } },
        select: { id: true },
      });
      if (found.length !== permissionCodes.length) {
        throw new BadRequestError('One or more permission codes are invalid');
      }
      found.forEach((p) => resolved.add(p.id));
    }

    return Array.from(resolved);
  }

  async listPermissions() {
    return prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }

  async list(user: AuthenticatedUser, filter: ListRolesFilter) {
    const pagination = getPaginationParams(filter.page, filter.limit);
    const companyId =
      user.isSuperAdmin && filter.companyId ? filter.companyId : user.companyId;

    const where: Prisma.RoleWhereInput = {
      OR: [{ companyId: null }, { companyId }],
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
      prisma.role.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        include: {
          rolePermissions: {
            include: {
              permission: { select: { id: true, code: true, module: true, description: true } },
            },
          },
          _count: { select: { employees: true } },
        },
      }),
      prisma.role.count({ where }),
    ]);

    return buildPaginatedResult(items, total, pagination);
  }

  async create(input: CreateRoleInput, user: AuthenticatedUser) {
    const targetCompanyId = user.isSuperAdmin
      ? (input.companyId ?? null)
      : user.companyId;

    if (targetCompanyId === null && !user.isSuperAdmin) {
      throw new ForbiddenError('Only Super Admin can create global system roles');
    }

    const existing = await prisma.role.findFirst({
      where: {
        companyId: targetCompanyId,
        code: input.code,
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(`Role with code "${input.code}" already exists`);
    }

    const permissionIds = await this.resolvePermissionIds(
      input.permissionIds,
      input.permissionCodes
    );

    return prisma.$transaction(async (tx) => {
      return tx.role.create({
        data: {
          companyId: targetCompanyId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isSystem: false,
          status: input.status ?? 'ACTIVE',
          ...(permissionIds.length > 0
            ? {
                rolePermissions: {
                  create: permissionIds.map((permissionId) => ({ permissionId })),
                },
              }
            : {}),
        },
        include: {
          rolePermissions: {
            include: {
              permission: { select: { id: true, code: true, module: true, description: true } },
            },
          },
        },
      });
    });
  }

  async update(id: string, input: UpdateRoleInput, user: AuthenticatedUser) {
    const existing = await prisma.role.findFirst({
      where: {
        id,
        ...(user.isSuperAdmin
          ? {}
          : { OR: [{ companyId: user.companyId }, { companyId: null }] }),
      },
    });

    if (!existing) {
      throw new NotFoundError('Not found');
    }

    if (existing.isSystem && !user.isSuperAdmin) {
      throw new ForbiddenError('Only Super Admin can modify system roles');
    }

    const shouldUpdatePermissions =
      input.permissionIds !== undefined || input.permissionCodes !== undefined;

    const permissionIds = shouldUpdatePermissions
      ? await this.resolvePermissionIds(input.permissionIds, input.permissionCodes)
      : [];

    return prisma.$transaction(async (tx) => {
      if (shouldUpdatePermissions) {
        await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
        if (permissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({
              roleId: existing.id,
              permissionId,
            })),
          });
        }
      }

      return tx.role.update({
        where: { id: existing.id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status ? { status: input.status } : {}),
        },
        include: {
          rolePermissions: {
            include: {
              permission: { select: { id: true, code: true, module: true, description: true } },
            },
          },
        },
      });
    });
  }
}

export const roleService = new RoleService();
