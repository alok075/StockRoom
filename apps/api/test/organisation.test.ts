import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/utils/jwt.js';
import { hashPassword } from '../src/utils/password.js';

interface Store {
  companies: any[];
  sites: any[];
  locations: any[];
  roles: any[];
  permissions: any[];
  rolePermissions: any[];
  employees: any[];
  employeeSites: any[];
}

const store: Store = {
  companies: [],
  sites: [],
  locations: [],
  roles: [],
  permissions: [],
  rolePermissions: [],
  employees: [],
  employeeSites: [],
};

let uuidCounter = 1;
function nextUuid() {
  const hex = (uuidCounter++).toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

function matchWhere(item: any, where: any): boolean {
  if (!where) return true;
  for (const [key, val] of Object.entries(where)) {
    if (key === 'OR' && Array.isArray(val)) {
      if (!val.some((sub) => matchWhere(item, sub))) return false;
      continue;
    }
    if (key === 'employeeSites' && val && typeof val === 'object' && 'some' in val) {
      const someClause = (val as any).some;
      const empSites = store.employeeSites.filter((es) => es.employeeId === item.id);
      if (!empSites.some((es) => matchWhere(es, someClause))) return false;
      continue;
    }
    if (key === 'site' && val && typeof val === 'object') {
      const site = store.sites.find((s) => s.id === item.siteId);
      if (!site || !matchWhere(site, val)) return false;
      continue;
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if ('in' in val) {
        if (!((val as any).in as any[]).includes(item[key])) return false;
        continue;
      }
      if ('contains' in val) {
        const needle = String((val as any).contains).toLowerCase();
        if (!String(item[key] ?? '').toLowerCase().includes(needle)) return false;
        continue;
      }
    }
    if (item[key] !== val) return false;
  }
  return true;
}

function hydrateEmployee(emp: any) {
  const company = store.companies.find((c) => c.id === emp.companyId);
  const role = store.roles.find((r) => r.id === emp.roleId);
  const rolePerms = store.rolePermissions
    .filter((rp) => rp.roleId === role?.id)
    .map((rp) => ({
      ...rp,
      permission: store.permissions.find((p) => p.id === rp.permissionId),
    }));
  const empSites = store.employeeSites
    .filter((es) => es.employeeId === emp.id)
    .map((es) => ({
      ...es,
      site: store.sites.find((s) => s.id === es.siteId),
    }));

  return {
    ...emp,
    company,
    role: role ? { ...role, rolePermissions: rolePerms } : null,
    employeeSites: empSites,
  };
}

function hydrateSite(site: any) {
  return {
    ...site,
    company: store.companies.find((c) => c.id === site.companyId),
    locations: store.locations.filter((l) => l.siteId === site.id),
    _count: {
      locations: store.locations.filter((l) => l.siteId === site.id).length,
      employeeSites: store.employeeSites.filter((es) => es.siteId === site.id).length,
    },
  };
}

function hydrateRole(role: any) {
  return {
    ...role,
    rolePermissions: store.rolePermissions
      .filter((rp) => rp.roleId === role.id)
      .map((rp) => ({
        ...rp,
        permission: store.permissions.find((p) => p.id === rp.permissionId),
      })),
    _count: {
      employees: store.employees.filter((e) => e.roleId === role.id).length,
    },
  };
}

const mockPrisma: any = {
  $queryRaw: vi.fn(async () => [{ '?column?': 1 }]),
  $transaction: vi.fn(async (fn: any) => fn(mockPrisma)),
  company: {
    findMany: vi.fn(async ({ where, skip = 0, take = 20 }: any = {}) =>
      store.companies
        .filter((c) => matchWhere(c, where))
        .slice(skip, skip + take)
        .map((c) => ({
          ...c,
          _count: {
            sites: store.sites.filter((s) => s.companyId === c.id).length,
            employees: store.employees.filter((e) => e.companyId === c.id).length,
          },
        }))
    ),
    count: vi.fn(async ({ where }: any = {}) =>
      store.companies.filter((c) => matchWhere(c, where)).length
    ),
    findUnique: vi.fn(async ({ where }: any) => {
      const c = store.companies.find((item) =>
        where.id ? item.id === where.id : item.code === where.code
      );
      if (!c) return null;
      return {
        ...c,
        _count: {
          sites: store.sites.filter((s) => s.companyId === c.id).length,
          employees: store.employees.filter((e) => e.companyId === c.id).length,
          locations: store.locations.filter((l) => l.companyId === c.id).length,
        },
      };
    }),
    create: vi.fn(async ({ data }: any) => {
      const created = { id: nextUuid(), createdAt: new Date(), updatedAt: new Date(), ...data };
      store.companies.push(created);
      return created;
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.companies.findIndex((c) => c.id === where.id);
      store.companies[idx] = { ...store.companies[idx], ...data, updatedAt: new Date() };
      return store.companies[idx];
    }),
  },
  site: {
    findMany: vi.fn(async ({ where, skip = 0, take = 20 }: any = {}) =>
      store.sites
        .filter((s) => matchWhere(s, where))
        .slice(skip, skip + take)
        .map(hydrateSite)
    ),
    count: vi.fn(async ({ where }: any = {}) =>
      store.sites.filter((s) => matchWhere(s, where)).length
    ),
    findFirst: vi.fn(async ({ where }: any) => {
      const found = store.sites.find((s) => matchWhere(s, where));
      return found ? hydrateSite(found) : null;
    }),
    findUnique: vi.fn(async ({ where }: any) => {
      if (where.id) return store.sites.find((s) => s.id === where.id) ?? null;
      if (where.companyId_code) {
        return (
          store.sites.find(
            (s) =>
              s.companyId === where.companyId_code.companyId &&
              s.code === where.companyId_code.code
          ) ?? null
        );
      }
      return null;
    }),
    create: vi.fn(async ({ data }: any) => {
      const created = { id: nextUuid(), createdAt: new Date(), updatedAt: new Date(), ...data };
      store.sites.push(created);
      return hydrateSite(created);
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.sites.findIndex((s) => s.id === where.id);
      store.sites[idx] = { ...store.sites[idx], ...data, updatedAt: new Date() };
      return hydrateSite(store.sites[idx]);
    }),
  },
  location: {
    findMany: vi.fn(async ({ where, skip = 0, take = 20 }: any = {}) =>
      store.locations
        .filter((l) => matchWhere(l, where))
        .slice(skip, skip + take)
        .map((l) => ({ ...l, site: store.sites.find((s) => s.id === l.siteId) }))
    ),
    count: vi.fn(async ({ where }: any = {}) =>
      store.locations.filter((l) => matchWhere(l, where)).length
    ),
    findFirst: vi.fn(async ({ where }: any) => {
      const found = store.locations.find((l) => matchWhere(l, where));
      return found ?? null;
    }),
    findUnique: vi.fn(async ({ where }: any) => {
      if (where.siteId_code) {
        return (
          store.locations.find(
            (l) => l.siteId === where.siteId_code.siteId && l.code === where.siteId_code.code
          ) ?? null
        );
      }
      return store.locations.find((l) => l.id === where.id) ?? null;
    }),
    create: vi.fn(async ({ data }: any) => {
      const created = { id: nextUuid(), createdAt: new Date(), updatedAt: new Date(), ...data };
      store.locations.push(created);
      return { ...created, site: store.sites.find((s) => s.id === created.siteId) };
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.locations.findIndex((l) => l.id === where.id);
      store.locations[idx] = { ...store.locations[idx], ...data, updatedAt: new Date() };
      return {
        ...store.locations[idx],
        site: store.sites.find((s) => s.id === store.locations[idx].siteId),
      };
    }),
  },
  permission: {
    findMany: vi.fn(async ({ where }: any = {}) =>
      store.permissions.filter((p) => matchWhere(p, where))
    ),
  },
  role: {
    findMany: vi.fn(async ({ where, skip = 0, take = 20 }: any = {}) =>
      store.roles
        .filter((r) => matchWhere(r, where))
        .slice(skip, skip + take)
        .map(hydrateRole)
    ),
    count: vi.fn(async ({ where }: any = {}) =>
      store.roles.filter((r) => matchWhere(r, where)).length
    ),
    findFirst: vi.fn(async ({ where }: any) => {
      const r = store.roles.find((role) => matchWhere(role, where));
      return r ? hydrateRole(r) : null;
    }),
    create: vi.fn(async ({ data }: any) => {
      const { rolePermissions, ...rest } = data;
      const created = { id: nextUuid(), createdAt: new Date(), updatedAt: new Date(), ...rest };
      store.roles.push(created);
      if (rolePermissions?.create) {
        for (const rp of rolePermissions.create) {
          store.rolePermissions.push({
            id: nextUuid(),
            roleId: created.id,
            permissionId: rp.permissionId,
            createdAt: new Date(),
          });
        }
      }
      return hydrateRole(created);
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.roles.findIndex((r) => r.id === where.id);
      store.roles[idx] = { ...store.roles[idx], ...data, updatedAt: new Date() };
      return hydrateRole(store.roles[idx]);
    }),
  },
  rolePermission: {
    deleteMany: vi.fn(async ({ where }: any) => {
      store.rolePermissions = store.rolePermissions.filter((rp) => rp.roleId !== where.roleId);
    }),
    createMany: vi.fn(async ({ data }: any) => {
      for (const item of data) {
        store.rolePermissions.push({ id: nextUuid(), createdAt: new Date(), ...item });
      }
    }),
  },
  employee: {
    findMany: vi.fn(async ({ where, skip = 0, take = 20 }: any = {}) =>
      store.employees
        .filter((e) => matchWhere(e, where))
        .slice(skip, skip + take)
        .map((e) => {
          const h = hydrateEmployee(e);
          const { passwordHash: _, ...safe } = h;
          return safe;
        })
    ),
    count: vi.fn(async ({ where }: any = {}) =>
      store.employees.filter((e) => matchWhere(e, where)).length
    ),
    findFirst: vi.fn(async ({ where }: any) => {
      const e = store.employees.find((emp) => matchWhere(emp, where));
      if (!e) return null;
      const h = hydrateEmployee(e);
      const { passwordHash: _, ...safe } = h;
      return safe;
    }),
    findUnique: vi.fn(async ({ where }: any) => {
      let e: any;
      if (where.id) e = store.employees.find((emp) => emp.id === where.id);
      else if (where.email) e = store.employees.find((emp) => emp.email === where.email);
      else if (where.companyId_employeeCode) {
        e = store.employees.find(
          (emp) =>
            emp.companyId === where.companyId_employeeCode.companyId &&
            emp.employeeCode === where.companyId_employeeCode.employeeCode
        );
      }
      return e ? hydrateEmployee(e) : null;
    }),
    create: vi.fn(async ({ data }: any) => {
      const { employeeSites, ...rest } = data;
      const created = { id: nextUuid(), createdAt: new Date(), updatedAt: new Date(), ...rest };
      store.employees.push(created);
      if (employeeSites?.create) {
        for (const es of employeeSites.create) {
          store.employeeSites.push({
            id: nextUuid(),
            employeeId: created.id,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...es,
          });
        }
      }
      const h = hydrateEmployee(created);
      const { passwordHash: _, ...safe } = h;
      return safe;
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.employees.findIndex((e) => e.id === where.id);
      store.employees[idx] = { ...store.employees[idx], ...data, updatedAt: new Date() };
      const h = hydrateEmployee(store.employees[idx]);
      const { passwordHash: _, ...safe } = h;
      return safe;
    }),
  },
  employeeSite: {
    deleteMany: vi.fn(async ({ where }: any) => {
      store.employeeSites = store.employeeSites.filter((es) => es.employeeId !== where.employeeId);
    }),
    createMany: vi.fn(async ({ data }: any) => {
      for (const item of data) {
        store.employeeSites.push({
          id: nextUuid(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...item,
        });
      }
    }),
  },
};

vi.mock('../src/config/prisma.js', () => ({
  prisma: new Proxy(
    {},
    {
      get: (_target, prop) => (mockPrisma as Record<string | symbol, unknown>)[prop],
    }
  ),
}));

vi.mock('../src/health.js', () => ({
  getHealthReport: vi.fn(async () => ({
    status: 'ok',
    service: 'stockroom-api',
    nodeVersion: process.version,
    timestamp: new Date().toISOString(),
    dependencies: { postgres: 'connected', redis: 'connected' },
  })),
}));

import { createApp } from '../src/app.js';

describe('Module 1: Organisation API & Multi-Tenant Isolation', () => {
  const app = createApp();

  let kashviId: string;
  let otherCompanyId: string;
  let kashviGodownId: string;
  let otherSiteId: string;
  let superAdminRoleId: string;
  let companyAdminRoleId: string;
  let storeStaffRoleId: string;

  let superAdminToken: string;
  let kashviAdminToken: string;
  let otherAdminToken: string;
  let storeStaffToken: string;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await hashPassword('StockRoom@2026');
  });

  beforeEach(() => {
    uuidCounter = 1;
    store.companies = [];
    store.sites = [];
    store.locations = [];
    store.roles = [];
    store.permissions = [];
    store.rolePermissions = [];
    store.employees = [];
    store.employeeSites = [];

    const permCodes = [
      'org:view',
      'companies:manage',
      'sites:manage',
      'locations:manage',
      'employees:manage',
      'roles:assign',
    ];
    for (const code of permCodes) {
      store.permissions.push({
        id: nextUuid(),
        code,
        module: 'ORGANISATION',
        description: code,
      });
    }

    superAdminRoleId = nextUuid();
    companyAdminRoleId = nextUuid();
    storeStaffRoleId = nextUuid();

    store.roles.push(
      { id: superAdminRoleId, companyId: null, code: 'SUPER_ADMIN', name: 'Super Admin', isSystem: true, status: 'ACTIVE' },
      { id: companyAdminRoleId, companyId: null, code: 'COMPANY_ADMIN', name: 'Company Admin', isSystem: true, status: 'ACTIVE' },
      { id: storeStaffRoleId, companyId: null, code: 'STORE_STAFF', name: 'Store Staff', isSystem: true, status: 'ACTIVE' }
    );

    for (const p of store.permissions) {
      store.rolePermissions.push({ id: nextUuid(), roleId: superAdminRoleId, permissionId: p.id });
      if (p.code !== 'companies:manage') {
        store.rolePermissions.push({ id: nextUuid(), roleId: companyAdminRoleId, permissionId: p.id });
      }
      if (p.code === 'org:view') {
        store.rolePermissions.push({ id: nextUuid(), roleId: storeStaffRoleId, permissionId: p.id });
      }
    }

    kashviId = nextUuid();
    otherCompanyId = nextUuid();
    store.companies.push(
      { id: kashviId, code: 'KASHVI', name: 'Kashvi Apparel Retail', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() },
      { id: otherCompanyId, code: 'OTHER', name: 'Other Apparel Co', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() }
    );

    kashviGodownId = nextUuid();
    otherSiteId = nextUuid();
    store.sites.push(
      { id: kashviGodownId, companyId: kashviId, code: 'GDN', name: 'Godown', type: 'GODOWN', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() },
      { id: otherSiteId, companyId: otherCompanyId, code: 'OT-1', name: 'Other Site 1', type: 'STORE', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() }
    );

    const superId = nextUuid();
    const kashviAdminId = nextUuid();
    const otherAdminId = nextUuid();
    const staffId = nextUuid();

    store.employees.push(
      { id: superId, companyId: kashviId, employeeCode: 'SA-1', fullName: 'Super Admin', email: 'super@stockroom.in', phone: '9999999991', passwordHash, roleId: superAdminRoleId, status: 'ACTIVE' },
      { id: kashviAdminId, companyId: kashviId, employeeCode: 'KA-1', fullName: 'Nikhil Jain', email: 'nikhil@kashvi.in', phone: '9999999992', passwordHash, roleId: companyAdminRoleId, status: 'ACTIVE' },
      { id: otherAdminId, companyId: otherCompanyId, employeeCode: 'OA-1', fullName: 'Other Admin', email: 'admin@other.in', phone: '9999999993', passwordHash, roleId: companyAdminRoleId, status: 'ACTIVE' },
      { id: staffId, companyId: kashviId, employeeCode: 'KS-1', fullName: 'Store Staff', email: 'staff@kashvi.in', phone: '9999999994', passwordHash, roleId: storeStaffRoleId, status: 'ACTIVE' }
    );

    store.employeeSites.push(
      { id: nextUuid(), companyId: kashviId, employeeId: kashviAdminId, siteId: kashviGodownId, isPrimary: true },
      { id: nextUuid(), companyId: otherCompanyId, employeeId: otherAdminId, siteId: otherSiteId, isPrimary: true }
    );

    superAdminToken = signAccessToken({ sub: superId, companyId: kashviId, email: 'super@stockroom.in', roleCode: 'SUPER_ADMIN' });
    kashviAdminToken = signAccessToken({ sub: kashviAdminId, companyId: kashviId, email: 'nikhil@kashvi.in', roleCode: 'COMPANY_ADMIN' });
    otherAdminToken = signAccessToken({ sub: otherAdminId, companyId: otherCompanyId, email: 'admin@other.in', roleCode: 'COMPANY_ADMIN' });
    storeStaffToken = signAccessToken({ sub: staffId, companyId: kashviId, email: 'staff@kashvi.in', roleCode: 'STORE_STAFF' });
  });

  it('returns health check on /health, /api/health, and /api/v1/health', async () => {
    const res1 = await request(app).get('/health');
    const res2 = await request(app).get('/api/health');
    const res3 = await request(app).get('/api/v1/health');
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res3.status).toBe(200);
    expect(res3.body.status).toBe('ok');
  });

  it('logs in via POST /api/v1/auth/login and rejects invalid password', async () => {
    const okRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nikhil@kashvi.in', password: 'StockRoom@2026' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.accessToken).toBeTruthy();

    const badRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nikhil@kashvi.in', password: 'WrongPassword' });
    expect(badRes.status).toBe(401);
  });

  it('rejects unauthenticated access to /api/companies', async () => {
    const res = await request(app).get('/api/companies');
    expect(res.status).toBe(401);
  });

  it('creates a company as Super Admin and rejects duplicate company code', async () => {
    const createRes = await request(app)
      .post('/api/companies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ code: 'NEWCO', name: 'New Apparel Co', city: 'Indore' });
    expect(createRes.status).toBe(201);

    const dupRes = await request(app)
      .post('/api/companies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ code: 'NEWCO', name: 'Duplicate Co' });
    expect(dupRes.status).toBe(409);
  });

  it('creates sites, rejects duplicate site code, and updates status', async () => {
    const s1 = await request(app)
      .post('/api/sites')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ code: 'S1', name: 'Store 1', type: 'STORE' });
    expect(s1.status).toBe(201);

    const dup = await request(app)
      .post('/api/sites')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ code: 'S1', name: 'Store 1 Duplicate', type: 'STORE' });
    expect(dup.status).toBe(409);

    const upd = await request(app)
      .put(`/api/sites/${s1.body.data.id}`)
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ status: 'INACTIVE' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.status).toBe('INACTIVE');
  });

  it('creates locations under a site and prevents duplicate codes per site', async () => {
    const loc1 = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ siteId: kashviGodownId, code: 'MAIN', name: 'Main Storage', type: 'MAIN_STORAGE' });
    expect(loc1.status).toBe(201);

    const dupLoc = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ siteId: kashviGodownId, code: 'MAIN', name: 'Main Storage 2', type: 'MAIN_STORAGE' });
    expect(dupLoc.status).toBe(409);
  });

  it('registers employees, assigns roles & sites, and omits passwordHash', async () => {
    const empRes = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({
        employeeCode: 'KAR-100',
        fullName: 'Pooja Solanki',
        email: 'pooja@kashvi.in',
        phone: '9826011111',
        password: 'Password@123',
        roleId: storeStaffRoleId,
        siteIds: [kashviGodownId],
      });
    expect(empRes.status).toBe(201);
    expect(empRes.body.data.passwordHash).toBeUndefined();
  });

  it('enforces RBAC permissions', async () => {
    const siteAttempt = await request(app)
      .post('/api/sites')
      .set('Authorization', `Bearer ${storeStaffToken}`)
      .send({ code: 'S9', name: 'Unauthorised Store', type: 'STORE' });
    expect(siteAttempt.status).toBe(403);
  });

  it('enforces multi-tenant isolation (one company cannot read or modify another company records)', async () => {
    const compRes = await request(app)
      .get(`/api/companies/${kashviId}`)
      .set('Authorization', `Bearer ${otherAdminToken}`);
    expect(compRes.status).toBe(404);

    const siteRes = await request(app)
      .get(`/api/sites/${kashviGodownId}`)
      .set('Authorization', `Bearer ${otherAdminToken}`);
    expect(siteRes.status).toBe(404);

    const locAttempt = await request(app)
      .post('/api/locations')
      .set('Authorization', `Bearer ${otherAdminToken}`)
      .send({ siteId: kashviGodownId, code: 'HACK', name: 'Cross Tenant', type: 'BACKROOM' });
    expect(locAttempt.status).toBe(404);
  });

  it('creates and updates custom company roles', async () => {
    const createRole = await request(app)
      .post('/api/roles')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({
        code: 'MERCHANDISER',
        name: 'Merchandiser',
        permissionCodes: ['org:view'],
      });
    expect(createRole.status).toBe(201);

    const updateRole = await request(app)
      .put(`/api/roles/${createRole.body.data.id}`)
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ name: 'Senior Merchandiser', permissionCodes: ['org:view', 'sites:manage'] });
    expect(updateRole.status).toBe(200);
    expect(updateRole.body.data.rolePermissions).toHaveLength(2);
  });
});
