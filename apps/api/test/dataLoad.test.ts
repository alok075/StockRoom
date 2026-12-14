import fs from 'node:fs/promises';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/utils/jwt.js';

interface MockDbStore {
  companies: any[];
  sites: any[];
  locations: any[];
  roles: any[];
  permissions: any[];
  rolePermissions: any[];
  employees: any[];
  employeeSites: any[];
  products: any[];
  productVariants: any[];
  stockBalances: any[];
  stockMovements: any[];
  dataImportJobs: any[];
  dataImportRows: any[];
}

const store: MockDbStore = {
  companies: [],
  sites: [],
  locations: [],
  roles: [],
  permissions: [],
  rolePermissions: [],
  employees: [],
  employeeSites: [],
  products: [],
  productVariants: [],
  stockBalances: [],
  stockMovements: [],
  dataImportJobs: [],
  dataImportRows: [],
};

let seq = 1;
function nextUuid(): string {
  const tail = (seq++).toString(16).padStart(12, '0');
  return `10000000-0000-4000-8000-${tail}`;
}

function matches(item: any, where: any): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (k === 'OR' && Array.isArray(v)) {
      if (!v.some((clause) => matches(item, clause))) return false;
      continue;
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if ('in' in v) {
        if (!((v as any).in as any[]).includes(item[k])) return false;
        continue;
      }
      if ('not' in v) {
        if (item[k] === (v as any).not) return false;
        continue;
      }
      if ('contains' in v) {
        const needle = String((v as any).contains).toLowerCase();
        if (!String(item[k] ?? '').toLowerCase().includes(needle)) return false;
        continue;
      }
    }
    if (item[k] !== v) return false;
  }
  return true;
}

const mockPrisma: any = {
  $queryRaw: vi.fn(async () => [{ '?column?': 1 }]),
  $transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb(mockPrisma)),
  employee: {
    findUnique: vi.fn(async ({ where }: any) => {
      const emp = store.employees.find((e) => (where.id ? e.id === where.id : e.email === where.email));
      if (!emp) return null;
      return {
        ...emp,
        company: store.companies.find((c) => c.id === emp.companyId),
        role: {
          ...store.roles.find((r) => r.id === emp.roleId),
          rolePermissions: store.rolePermissions
            .filter((rp) => rp.roleId === emp.roleId)
            .map((rp) => ({
              permission: store.permissions.find((p) => p.id === rp.permissionId),
            })),
        },
        employeeSites: store.employeeSites.filter((es) => es.employeeId === emp.id),
      };
    }),
  },
  site: {
    findMany: vi.fn(async ({ where, include }: any = {}) => {
      const items = store.sites.filter((s) => matches(s, where));
      if (include?.locations) {
        return items.map((s) => ({
          ...s,
          locations: store.locations.filter((l) => l.siteId === s.id && matches(l, include.locations.where)),
        }));
      }
      return items;
    }),
  },
  product: {
    createMany: vi.fn(async ({ data }: any) => {
      const seen = new Set(store.products.map((p) => `${p.companyId}:${p.styleCode}`));
      let count = 0;
      for (const row of data) {
        const key = `${row.companyId}:${row.styleCode}`;
        if (!seen.has(key)) {
          seen.add(key);
          store.products.push({
            id: nextUuid(),
            status: 'ACTIVE',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...row,
          });
          count += 1;
        }
      }
      return { count };
    }),
    findMany: vi.fn(async ({ where, skip = 0, take, include }: any = {}) => {
      let rows = store.products.filter((p) => matches(p, where));
      const sliced = take !== undefined ? rows.slice(skip, skip + take) : rows.slice(skip);
      if (include?.variants) {
        return sliced.map((p) => ({
          ...p,
          variants: store.productVariants
            .filter((v) => v.productId === p.id)
            .map((v) => ({
              ...v,
              stockBalances: store.stockBalances
                .filter((sb) => sb.variantId === v.id)
                .map((sb) => ({
                  ...sb,
                  site: store.sites.find((s) => s.id === sb.siteId),
                })),
            })),
        }));
      }
      return sliced;
    }),
    count: vi.fn(async ({ where }: any = {}) => store.products.filter((p) => matches(p, where)).length),
  },
  productVariant: {
    createMany: vi.fn(async ({ data }: any) => {
      const seen = new Set(store.productVariants.map((v) => `${v.companyId}:${v.skuCode}`));
      let count = 0;
      for (const row of data) {
        const key = `${row.companyId}:${row.skuCode}`;
        if (!seen.has(key)) {
          seen.add(key);
          store.productVariants.push({
            id: nextUuid(),
            status: 'ACTIVE',
            barcode: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...row,
          });
          count += 1;
        }
      }
      return { count };
    }),
    findMany: vi.fn(async ({ where }: any = {}) =>
      store.productVariants.filter((v) => matches(v, where)),
    ),
  },
  stockBalance: {
    findMany: vi.fn(async ({ where }: any = {}) =>
      store.stockBalances.filter((b) => matches(b, where)),
    ),
    createMany: vi.fn(async ({ data }: any) => {
      const seen = new Set(
        store.stockBalances.map(
          (b) => `${b.companyId}:${b.siteId}:${b.locationId ?? 'NULL'}:${b.variantId}`,
        ),
      );
      let count = 0;
      for (const row of data) {
        const key = `${row.companyId}:${row.siteId}:${row.locationId ?? 'NULL'}:${row.variantId}`;
        if (!seen.has(key)) {
          seen.add(key);
          store.stockBalances.push({
            id: nextUuid(),
            onHandQty: 0,
            inTransitQty: 0,
            customerHoldQty: 0,
            tailorHoldQty: 0,
            version: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...row,
          });
          count += 1;
        }
      }
      return { count };
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.stockBalances.findIndex((b) => b.id === where.id);
      const item = store.stockBalances[idx];
      if (data.onHandQty?.increment) {
        item.onHandQty += data.onHandQty.increment;
      }
      if (data.version?.increment) {
        item.version += data.version.increment;
      }
      if (data.firstReceiptDate) {
        item.firstReceiptDate = data.firstReceiptDate;
      }
      return item;
    }),
  },
  stockMovement: {
    findMany: vi.fn(async ({ where, skip = 0, take }: any = {}) => {
      const items = store.stockMovements.filter((m) => matches(m, where));
      return take !== undefined ? items.slice(skip, skip + take) : items.slice(skip);
    }),
    createMany: vi.fn(async ({ data }: any) => {
      const seen = new Set(
        store.stockMovements
          .filter((m) => Boolean(m.importKey))
          .map((m) => `${m.companyId}:${m.importKey}`),
      );
      let count = 0;
      for (const row of data) {
        const key = row.importKey ? `${row.companyId}:${row.importKey}` : null;
        if (!key || !seen.has(key)) {
          if (key) seen.add(key);
          store.stockMovements.push({
            id: nextUuid(),
            createdAt: new Date(),
            ...row,
          });
          count += 1;
        }
      }
      return { count };
    }),
    count: vi.fn(
      async ({ where }: any = {}) => store.stockMovements.filter((m) => matches(m, where)).length,
    ),
  },
  dataImportJob: {
    create: vi.fn(async ({ data }: any) => {
      const job = {
        id: nextUuid(),
        status: 'QUEUED',
        totalRows: 0,
        loadedCount: 0,
        correctedCount: 0,
        skippedCount: 0,
        alreadyImportedRows: 0,
        errorMessage: null,
        queueJobId: null,
        startedAt: null,
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      store.dataImportJobs.push(job);
      return job;
    }),
    findUnique: vi.fn(async ({ where }: any) =>
      store.dataImportJobs.find((j) => j.id === where.id) ?? null,
    ),
    findFirst: vi.fn(async ({ where, include }: any) => {
      const job = store.dataImportJobs.find((j) => matches(j, where)) ?? null;
      if (!job) return null;
      if (include?.triggeredBy) {
        const emp = store.employees.find((e) => e.id === job.triggeredById);
        return { ...job, triggeredBy: emp };
      }
      return job;
    }),
    findMany: vi.fn(async ({ where, skip = 0, take }: any = {}) => {
      const items = store.dataImportJobs
        .filter((j) => matches(j, where))
        .slice()
        .reverse();
      return take !== undefined ? items.slice(skip, skip + take) : items.slice(skip);
    }),
    count: vi.fn(
      async ({ where }: any = {}) => store.dataImportJobs.filter((j) => matches(j, where)).length,
    ),
    update: vi.fn(async ({ where, data }: any) => {
      const idx = store.dataImportJobs.findIndex((j) => j.id === where.id);
      store.dataImportJobs[idx] = {
        ...store.dataImportJobs[idx],
        ...data,
        updatedAt: new Date(),
      };
      return store.dataImportJobs[idx];
    }),
  },
  dataImportRow: {
    deleteMany: vi.fn(async ({ where }: any) => {
      const before = store.dataImportRows.length;
      store.dataImportRows = store.dataImportRows.filter((r) => !matches(r, where));
      return { count: before - store.dataImportRows.length };
    }),
    createMany: vi.fn(async ({ data }: any) => {
      for (const row of data) {
        store.dataImportRows.push({
          id: nextUuid(),
          createdAt: new Date(),
          ...row,
        });
      }
      return { count: data.length };
    }),
    findMany: vi.fn(async ({ where, skip = 0, take }: any = {}) => {
      const items = store.dataImportRows
        .filter((r) => matches(r, where))
        .sort((a, b) => a.rowNumber - b.rowNumber);
      return take !== undefined ? items.slice(skip, skip + take) : items.slice(skip);
    }),
    count: vi.fn(
      async ({ where }: any = {}) => store.dataImportRows.filter((r) => matches(r, where)).length,
    ),
  },
};

vi.mock('../src/config/prisma.js', () => ({ prisma: mockPrisma }));

const { createApp } = await import('../src/app.js');
const { normalizeStockRow } = await import('../src/modules/data-load/dataLoad.normalizer.js');
const { parseStockWorkbook } = await import('../src/modules/data-load/dataLoad.parser.js');
const { KASHVI_EXPECTED_HEADERS } = await import('../src/modules/data-load/dataLoad.types.js');

const app = createApp();

let kashviCompanyId = '';
let demoCompanyId = '';
let kashviAdminToken = '';
let demoAdminToken = '';

function seedTestContext() {
  store.companies = [];
  store.sites = [];
  store.locations = [];
  store.roles = [];
  store.permissions = [];
  store.rolePermissions = [];
  store.employees = [];
  store.employeeSites = [];
  store.products = [];
  store.productVariants = [];
  store.stockBalances = [];
  store.stockMovements = [];
  store.dataImportJobs = [];
  store.dataImportRows = [];
  seq = 1;

  kashviCompanyId = nextUuid();
  demoCompanyId = nextUuid();
  store.companies.push(
    { id: kashviCompanyId, code: 'KASHVI', name: 'Kashvi Apparel Retail', status: 'ACTIVE' },
    { id: demoCompanyId, code: 'DEMO', name: 'Demo Apparel Co', status: 'ACTIVE' },
  );

  for (const code of ['S1', 'S2', 'S3', 'S4', 'S5', 'OUT', 'GDN']) {
    const siteId = nextUuid();
    store.sites.push({ id: siteId, companyId: kashviCompanyId, code, name: code, status: 'ACTIVE' });
    store.locations.push({
      id: nextUuid(),
      companyId: kashviCompanyId,
      siteId,
      code: 'MAIN',
      name: 'Main Storage',
      status: 'ACTIVE',
    });
  }

  const permCodes = ['data-load:view', 'data-load:manage', 'items:view', 'stock:view'];
  const permIds = permCodes.map((code) => {
    const id = nextUuid();
    store.permissions.push({ id, code });
    return id;
  });

  const kashviRoleId = nextUuid();
  const demoRoleId = nextUuid();
  store.roles.push(
    { id: kashviRoleId, code: 'COMPANY_ADMIN', name: 'Company Admin', status: 'ACTIVE' },
    { id: demoRoleId, code: 'COMPANY_ADMIN', name: 'Company Admin', status: 'ACTIVE' },
  );
  for (const pid of permIds) {
    store.rolePermissions.push({ roleId: kashviRoleId, permissionId: pid });
    store.rolePermissions.push({ roleId: demoRoleId, permissionId: pid });
  }

  const kashviEmpId = nextUuid();
  const demoEmpId = nextUuid();
  store.employees.push(
    {
      id: kashviEmpId,
      companyId: kashviCompanyId,
      employeeCode: 'KSH-002',
      fullName: 'Nikhil Jain',
      email: 'nikhil.jain@kashviapparel.in',
      roleId: kashviRoleId,
      status: 'ACTIVE',
    },
    {
      id: demoEmpId,
      companyId: demoCompanyId,
      employeeCode: 'DMO-001',
      fullName: 'Demo Admin',
      email: 'admin@demo.test',
      roleId: demoRoleId,
      status: 'ACTIVE',
    },
  );

  kashviAdminToken = signAccessToken({
    sub: kashviEmpId,
    companyId: kashviCompanyId,
    email: 'nikhil.jain@kashviapparel.in',
    roleCode: 'COMPANY_ADMIN',
  });
  demoAdminToken = signAccessToken({
    sub: demoEmpId,
    companyId: demoCompanyId,
    email: 'admin@demo.test',
    roleCode: 'COMPANY_ADMIN',
  });
}

describe('Week 2: Kashvi Stock Excel Parser, Normalizer, & Idempotent BullMQ Loader', () => {
  beforeAll(() => {
    seedTestContext();
  });

  beforeEach(() => {
    // Keep seeded companies/sites, reset per-test if needed explicitly inside idempotency suite
  });

  it('parses the actual KASHVI_STOCK_DUMP_18NOV.xlsx file with 4,806 data rows and expected 15 columns', async () => {
    const parsed = await parseStockWorkbook();
    expect(parsed.sheetName).toBe('STOCK');
    expect(parsed.headers).toEqual([...KASHVI_EXPECTED_HEADERS]);
    expect(parsed.rows).toHaveLength(4806);
    expect(parsed.rows[0]?.STYLE_CD).toBe('DRS-2987');
    expect(parsed.rows[1]?.STYLE_CD).toBe('top 3007');
    expect(parsed.rows[2]?.STYLE_CD).toBe('DRS-3009');
    expect(parsed.rows[3]?.STYLE_CD).toBe('DRS-1396');
    expect(parsed.rows[4]?.STYLE_CD).toBe('LEG-2993');
  });

  it('normalizes messy client data rows cleanly and skips invalid rows with explicit reasons', () => {
    const cleanRow = normalizeStockRow({
      rowNumber: 1,
      STYLE_CD: 'DRS-3009',
      DESC: 'Dress Rayon Maxi',
      CLR: 'Mustard',
      SZ: '44',
      SEASON: 'AW26',
      MRP: 1299,
      S1: 0,
      S2: 1,
      S3: 2,
      S4: 6,
      S5: 1,
      OUT: 4,
      GDN: 2,
      SUPP: 'Surat Textile Hub',
      RCPT_DT: '25/09/2026',
    });
    expect(cleanRow.outcome).toBe('LOADED');
    expect(cleanRow.corrections).toHaveLength(0);

    const correctedRow = normalizeStockRow({
      rowNumber: 2,
      STYLE_CD: 'TOP-3823-42',
      DESC: 'SHIRT LINEN',
      CLR: 'Teel',
      SZ: null,
      SEASON: 'Fest-26',
      MRP: '2499/-',
      S1: 1,
      S2: 0,
      S3: 0,
      S4: 0,
      S5: 0,
      OUT: 2,
      GDN: 5,
      SUPP: 'JPH',
      RCPT_DT: '14-06-25',
    });
    expect(correctedRow.outcome).toBe('CORRECTED');
    expect(correctedRow.normalized.styleCode).toBe('TOP-3823');
    expect(correctedRow.normalized.size).toBe('42');
    expect(correctedRow.normalized.colour).toBe('Teal');
    expect(correctedRow.normalized.mrp).toBe(2499);
    expect(correctedRow.normalized.supplier).toBe('Jaipur Print House');
    expect(correctedRow.normalized.season).toBe('FEST26');
    expect(correctedRow.corrections.length).toBeGreaterThanOrEqual(6);

    const inferredClrRow = normalizeStockRow({
      rowNumber: 3,
      STYLE_CD: 'TOP-2413',
      DESC: 'SHIRT LINEN PINK',
      CLR: null,
      SZ: 'S',
      SEASON: 'FEST26',
      MRP: 999,
      S1: 1,
      S2: 0,
      S3: 0,
      S4: 0,
      S5: 0,
      OUT: 0,
      GDN: 4,
      SUPP: 'JPH',
      RCPT_DT: '21/07/2024',
    });
    expect(inferredClrRow.outcome).toBe('CORRECTED');
    expect(inferredClrRow.normalized.colour).toBe('Pink');

    const negativeQtyRow = normalizeStockRow({
      rowNumber: 4,
      STYLE_CD: 'KRT-2931',
      DESC: 'Cotton Kurta',
      CLR: 'Peach',
      SZ: 'L',
      SEASON: 'FEST26',
      MRP: 1299,
      S1: 9,
      S2: 6,
      S3: 9,
      S4: 0,
      S5: 1,
      OUT: -3,
      GDN: 12,
      SUPP: 'Malwa Ethnic Wear',
      RCPT_DT: '21/07/2024',
    });
    expect(negativeQtyRow.outcome).toBe('SKIPPED');
    expect(negativeQtyRow.reason).toContain('Negative stock quantity in OUT (-3)');

    const missingClrAndMrp = normalizeStockRow({
      rowNumber: 5,
      STYLE_CD: 'LEG-2993',
      DESC: 'Legging Ankle Length',
      CLR: null,
      SZ: '42',
      SEASON: 'Summer26',
      MRP: 0,
      S1: 9,
      S2: 1,
      S3: 1,
      S4: 3,
      S5: 0,
      OUT: 1,
      GDN: 24,
      SUPP: 'S.B.Garments',
      RCPT_DT: '01/04/2026',
    });
    expect(missingClrAndMrp.outcome).toBe('SKIPPED');
    expect(missingClrAndMrp.reason).toContain('Missing colour');
    expect(missingClrAndMrp.reason).toContain('Missing or non-positive MRP');
  });

  it('loads all 4,806 rows cleanly via API, writes full CSV report, is strictly idempotent on re-run, and enforces company isolation', async () => {
    seedTestContext();

    // First import run
    const run1Res = await request(app)
      .post('/api/v1/data-loads/kashvi')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ synchronous: true });

    expect(run1Res.status).toBe(201);
    const job1 = run1Res.body.data.job;
    expect(job1.status).toBe('COMPLETED');
    expect(job1.totalRows).toBe(4806);
    expect(job1.loadedCount + job1.correctedCount + job1.skippedCount).toBe(4806);
    expect(job1.loadedCount).toBeGreaterThan(0);
    expect(job1.correctedCount).toBeGreaterThan(0);
    expect(job1.skippedCount).toBeGreaterThan(0);

    const productsAfterRun1 = store.products.length;
    const variantsAfterRun1 = store.productVariants.length;
    const movementsAfterRun1 = store.stockMovements.length;
    const totalOnHandAfterRun1 = store.stockBalances.reduce((acc, b) => acc + b.onHandQty, 0);

    expect(productsAfterRun1).toBeGreaterThan(0);
    expect(variantsAfterRun1).toBeGreaterThan(4000);
    expect(movementsAfterRun1).toBeGreaterThan(10000);
    expect(totalOnHandAfterRun1).toBeGreaterThan(50000);

    // Check row report API contains every row (total === 4806)
    const rowsRes = await request(app)
      .get(`/api/v1/data-loads/${job1.id}/rows?page=1&limit=25`)
      .set('Authorization', `Bearer ${kashviAdminToken}`);
    expect(rowsRes.status).toBe(200);
    expect(rowsRes.body.meta.total).toBe(4806);
    expect(rowsRes.body.data).toHaveLength(25);

    // Check CSV report download contains 1 header + 4806 data lines
    const csvRes = await request(app)
      .get(`/api/v1/data-loads/${job1.id}/report?format=csv`)
      .set('Authorization', `Bearer ${kashviAdminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    const csvLines = csvRes.text.trim().split('\n');
    expect(csvLines).toHaveLength(4807);

    // Second import run — must give EXACT SAME counts and EXACT SAME DB stock state
    const run2Res = await request(app)
      .post('/api/v1/data-loads/kashvi')
      .set('Authorization', `Bearer ${kashviAdminToken}`)
      .send({ synchronous: true });

    expect(run2Res.status).toBe(201);
    const job2 = run2Res.body.data.job;
    expect(job2.status).toBe('COMPLETED');
    expect(job2.totalRows).toBe(job1.totalRows);
    expect(job2.loadedCount).toBe(job1.loadedCount);
    expect(job2.correctedCount).toBe(job1.correctedCount);
    expect(job2.skippedCount).toBe(job1.skippedCount);
    expect(job2.alreadyImportedRows).toBeGreaterThan(4000);

    expect(store.products.length).toBe(productsAfterRun1);
    expect(store.productVariants.length).toBe(variantsAfterRun1);
    expect(store.stockMovements.length).toBe(movementsAfterRun1);
    expect(store.stockBalances.reduce((acc, b) => acc + b.onHandQty, 0)).toBe(totalOnHandAfterRun1);

    // Tenant isolation check: DEMO company admin cannot view KASHVI's import job or rows
    const crossCompanyRes = await request(app)
      .get(`/api/v1/data-loads/${job1.id}`)
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(crossCompanyRes.status).toBe(404);

    // Cleanup generated CSV test artifacts in reports/
    await fs.rm(`reports/data-load-${job1.id}.csv`, { force: true }).catch(() => undefined);
    await fs.rm(`reports/data-load-${job2.id}.csv`, { force: true }).catch(() => undefined);
  }, 15000);
});
