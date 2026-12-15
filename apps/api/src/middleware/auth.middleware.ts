import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { UnauthorizedError } from '../utils/errors.js';
import { verifyAccessToken } from '../utils/jwt.js';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Access token is empty');
    }

    const decoded = verifyAccessToken(token);

    const employee = await prisma.employee.findUnique({
      where: { id: decoded.sub },
      include: {
        company: { select: { id: true, status: true } },
        role: {
          include: {
            rolePermissions: {
              include: { permission: { select: { code: true } } },
            },
          },
        },
        employeeSites: { select: { siteId: true } },
      },
    });

    if (!employee || employee.status !== 'ACTIVE') {
      throw new UnauthorizedError('Account is inactive or does not exist');
    }

    if (employee.company.status !== 'ACTIVE' && employee.role.code !== 'SUPER_ADMIN') {
      throw new UnauthorizedError('Company account is inactive');
    }

    if (employee.role.status !== 'ACTIVE') {
      throw new UnauthorizedError('Assigned role is inactive');
    }

    req.user = {
      employeeId: employee.id,
      companyId: employee.companyId,
      email: employee.email,
      fullName: employee.fullName,
      roleId: employee.roleId,
      roleCode: employee.role.code,
      isSuperAdmin: employee.role.code === 'SUPER_ADMIN',
      permissions: employee.role.rolePermissions.map((rp) => rp.permission.code),
      assignedSiteIds: employee.employeeSites.map((es) => es.siteId),
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}
