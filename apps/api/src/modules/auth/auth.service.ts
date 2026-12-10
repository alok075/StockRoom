import { prisma } from '../../config/prisma.js';
import { UnauthorizedError } from '../../utils/errors.js';
import { signAccessToken } from '../../utils/jwt.js';
import { verifyPassword } from '../../utils/password.js';
import type { LoginInput } from './auth.validation.js';

export class AuthService {
  async login(input: LoginInput) {
    const employee = await prisma.employee.findUnique({
      where: { email: input.email },
      include: {
        company: {
          select: { id: true, code: true, name: true, status: true },
        },
        role: {
          include: {
            rolePermissions: {
              include: { permission: { select: { code: true } } },
            },
          },
        },
        employeeSites: {
          include: {
            site: {
              select: { id: true, code: true, name: true, type: true, status: true },
            },
          },
        },
      },
    });

    if (!employee) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordValid = await verifyPassword(input.password, employee.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (employee.status !== 'ACTIVE') {
      throw new UnauthorizedError('Your account has been deactivated');
    }

    if (employee.company.status !== 'ACTIVE' && employee.role.code !== 'SUPER_ADMIN') {
      throw new UnauthorizedError('Company account is inactive');
    }

    if (employee.role.status !== 'ACTIVE') {
      throw new UnauthorizedError('Assigned role is inactive');
    }

    await prisma.employee.update({
      where: { id: employee.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signAccessToken({
      sub: employee.id,
      companyId: employee.companyId,
      email: employee.email,
      roleCode: employee.role.code,
    });

    return {
      accessToken: token,
      tokenType: 'Bearer',
      user: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        email: employee.email,
        phone: employee.phone,
        company: employee.company,
        role: {
          id: employee.role.id,
          code: employee.role.code,
          name: employee.role.name,
        },
        permissions: employee.role.rolePermissions.map((rp) => rp.permission.code),
        sites: employee.employeeSites.map((es) => ({
          ...es.site,
          isPrimary: es.isPrimary,
        })),
      },
    };
  }

  async getMe(employeeId: string) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        company: {
          select: { id: true, code: true, name: true, status: true },
        },
        role: {
          include: {
            rolePermissions: {
              include: { permission: { select: { code: true } } },
            },
          },
        },
        employeeSites: {
          include: {
            site: {
              select: { id: true, code: true, name: true, type: true, status: true },
            },
          },
        },
      },
    });

    if (!employee) {
      throw new UnauthorizedError('User not found');
    }

    return {
      id: employee.id,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      status: employee.status,
      company: employee.company,
      role: {
        id: employee.role.id,
        code: employee.role.code,
        name: employee.role.name,
      },
      permissions: employee.role.rolePermissions.map((rp) => rp.permission.code),
      sites: employee.employeeSites.map((es) => ({
        ...es.site,
        isPrimary: es.isPrimary,
      })),
    };
  }
}

export const authService = new AuthService();
