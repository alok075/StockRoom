import { LocationType, PrismaClient, SiteType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import '../src/config.js';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://stockroom:stockroom@localhost:5432/stockroom?schema=public';
}

const prisma = new PrismaClient();

const PERMISSIONS = [
  { code: 'org:view', module: 'ORGANISATION', description: 'View organisation information' },
  { code: 'companies:manage', module: 'ORGANISATION', description: 'Create and update companies' },
  { code: 'sites:manage', module: 'ORGANISATION', description: 'Create and update sites' },
  { code: 'locations:manage', module: 'ORGANISATION', description: 'Create and update locations' },
  { code: 'employees:manage', module: 'ORGANISATION', description: 'Manage employees and site assignments' },
  { code: 'roles:assign', module: 'ORGANISATION', description: 'Manage roles and assign permissions' },
  { code: 'stock:view', module: 'INVENTORY', description: 'View stock levels across sites' },
  { code: 'items:view', module: 'INVENTORY', description: 'View item master products and SKUs' },
  { code: 'data-load:view', module: 'DATA_LOAD', description: 'View stock data import jobs and row reports' },
  { code: 'data-load:manage', module: 'DATA_LOAD', description: 'Trigger client stock Excel data import jobs' },
  { code: 'transfers:view', module: 'TRANSFERS', description: 'View transfers and transfer history' },
  { code: 'transfers:create', module: 'TRANSFERS', description: 'Create draft transfers and cancel drafts' },
  { code: 'transfers:dispatch', module: 'TRANSFERS', description: 'Dispatch pending transfers from source site' },
  { code: 'transfers:receive', module: 'TRANSFERS', description: 'Receive incoming transfers at destination site' },
];

const SYSTEM_ROLES = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Platform-wide administrator with access across all companies',
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'COMPANY_ADMIN',
    name: 'Company Admin',
    description: 'Full administrative control within assigned company',
    permissions: PERMISSIONS.filter((p) => p.code !== 'companies:manage').map((p) => p.code),
  },
  {
    code: 'SITE_MANAGER',
    name: 'Site Manager',
    description: 'Store/site manager who manages locations, creates/receives/dispatches transfers',
    permissions: [
      'org:view',
      'locations:manage',
      'stock:view',
      'items:view',
      'data-load:view',
      'transfers:view',
      'transfers:create',
      'transfers:dispatch',
      'transfers:receive',
    ],
  },
  {
    code: 'STORE_STAFF',
    name: 'Store Staff',
    description: 'Retail floor & counter staff who view stock and create/receive store transfers',
    permissions: ['org:view', 'stock:view', 'items:view', 'transfers:view', 'transfers:create', 'transfers:receive'],
  },
  {
    code: 'WAREHOUSE_STAFF',
    name: 'Warehouse Staff',
    description: 'Godown/warehouse staff who prepare and dispatch stock transfers',
    permissions: [
      'org:view',
      'locations:manage',
      'stock:view',
      'items:view',
      'items:view',
      'data-load:view',
      'transfers:view',
      'transfers:create',
      'transfers:dispatch',
      'transfers:receive',
    ],
  },
];

const KASHVI_SITES: Array<{ code: string; name: string; type: SiteType; address: string; phone: string }> = [
  { code: 'S1', name: 'Store 1', type: 'STORE', address: 'Vijay Nagar, Indore, MP 452010', phone: '0731-4001001' },
  { code: 'S2', name: 'Store 2', type: 'STORE', address: 'Rajwada, Indore, MP 452002', phone: '0731-4001002' },
  { code: 'S3', name: 'Store 3', type: 'STORE', address: 'MG Road, Indore, MP 452001', phone: '0731-4001003' },
  { code: 'S4', name: 'Store 4', type: 'STORE', address: 'Sapna Sangeeta Road, Indore, MP 452001', phone: '0731-4001004' },
  { code: 'S5', name: 'Store 5', type: 'STORE', address: 'Bhawarkua, Indore, MP 452014', phone: '0731-4001005' },
  { code: 'OUT', name: 'Outlet', type: 'OUTLET', address: 'Dewas Naka, Indore, MP 452010', phone: '0731-4001006' },
  { code: 'GDN', name: 'Godown', type: 'GODOWN', address: '27, Palda Industrial Area, Indore 452020', phone: '0731-4001007' },
];

const DEFAULT_LOCATIONS: Array<{ code: string; name: string; type: LocationType }> = [
  { code: 'MAIN', name: 'Main Storage', type: 'MAIN_STORAGE' },
  { code: 'DISP', name: 'Display Area', type: 'DISPLAY_AREA' },
  { code: 'BACK', name: 'Backroom', type: 'BACKROOM' },
  { code: 'DMG', name: 'Damaged Stock Area', type: 'DAMAGED_STOCK' },
  { code: 'TAIL', name: 'Tailoring Area', type: 'TAILORING_AREA' },
];

async function main() {
  console.log('Seeding StockRoom database...');

  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
    permissionMap.set(perm.code, record.id);
  }

  const roleMap = new Map<string, string>();
  for (const roleDef of SYSTEM_ROLES) {
    let role = await prisma.role.findFirst({
      where: { companyId: null, code: roleDef.code },
    });

    if (!role) {
      role = await prisma.role.create({
        data: {
          companyId: null,
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          isSystem: true,
          status: 'ACTIVE',
        },
      });
    }

    roleMap.set(roleDef.code, role.id);

    for (const permCode of roleDef.permissions) {
      const permissionId = permissionMap.get(permCode);
      if (permissionId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }

  const kashvi = await prisma.company.upsert({
    where: { code: 'KASHVI' },
    update: {},
    create: {
      code: 'KASHVI',
      name: 'Kashvi Apparel Retail',
      gstin: '23XXXXX0000X1ZX',
      address: '27, Palda Industrial Area',
      city: 'Indore',
      state: 'Madhya Pradesh',
      postalCode: '452020',
      phone: '0731-XXXXXXX',
      email: 'ops@kashviapparel.in',
      status: 'ACTIVE',
    },
  });

  const kashviSiteMap = new Map<string, string>();
  for (const siteDef of KASHVI_SITES) {
    const site = await prisma.site.upsert({
      where: { companyId_code: { companyId: kashvi.id, code: siteDef.code } },
      update: {},
      create: {
        companyId: kashvi.id,
        code: siteDef.code,
        name: siteDef.name,
        type: siteDef.type,
        address: siteDef.address,
        phone: siteDef.phone,
        status: 'ACTIVE',
      },
    });
    kashviSiteMap.set(siteDef.code, site.id);

    for (const locDef of DEFAULT_LOCATIONS) {
      await prisma.location.upsert({
        where: { siteId_code: { siteId: site.id, code: locDef.code } },
        update: {},
        create: {
          companyId: kashvi.id,
          siteId: site.id,
          code: locDef.code,
          name: locDef.name,
          type: locDef.type,
          status: 'ACTIVE',
        },
      });
    }
  }

  const defaultPasswordHash = await bcrypt.hash('StockRoom@2026', 12);

  const seedEmployees = [
    {
      employeeCode: 'KAR-001',
      fullName: 'Super Admin',
      email: 'superadmin@stockroom.in',
      phone: '9800000001',
      roleCode: 'SUPER_ADMIN',
      siteCodes: KASHVI_SITES.map((s) => s.code),
    },
    {
      employeeCode: 'KAR-002',
      fullName: 'Nikhil Jain',
      email: 'nikhil.jain@kashviapparel.in',
      phone: '9826000001',
      roleCode: 'COMPANY_ADMIN',
      siteCodes: KASHVI_SITES.map((s) => s.code),
    },
    {
      employeeCode: 'KAR-003',
      fullName: 'Farukh Sheikh',
      email: 'farukh.sheikh@kashviapparel.in',
      phone: '9826000002',
      roleCode: 'WAREHOUSE_STAFF',
      siteCodes: ['GDN'],
    },
    {
      employeeCode: 'KAR-004',
      fullName: 'Store 1 Manager',
      email: 'manager.s1@kashviapparel.in',
      phone: '9826000003',
      roleCode: 'SITE_MANAGER',
      siteCodes: ['S1'],
    },
    {
      employeeCode: 'KAR-005',
      fullName: 'Store 1 Staff',
      email: 'staff.s1@kashviapparel.in',
      phone: '9826000004',
      roleCode: 'STORE_STAFF',
      siteCodes: ['S1'],
    },
  ];

  for (const empDef of seedEmployees) {
    const existing = await prisma.employee.findUnique({ where: { email: empDef.email } });
    if (!existing) {
      await prisma.employee.create({
        data: {
          companyId: kashvi.id,
          employeeCode: empDef.employeeCode,
          fullName: empDef.fullName,
          email: empDef.email,
          phone: empDef.phone,
          passwordHash: defaultPasswordHash,
          roleId: roleMap.get(empDef.roleCode)!,
          status: 'ACTIVE',
          employeeSites: {
            create: empDef.siteCodes.map((code, index) => ({
              companyId: kashvi.id,
              siteId: kashviSiteMap.get(code)!,
              isPrimary: index === 0,
            })),
          },
        },
      });
    }
  }

  const demoCompany = await prisma.company.upsert({
    where: { code: 'DEMO' },
    update: {},
    create: {
      code: 'DEMO',
      name: 'Malwa Textiles Demo Ltd',
      city: 'Bhopal',
      state: 'Madhya Pradesh',
      status: 'ACTIVE',
    },
  });

  const demoSite = await prisma.site.upsert({
    where: { companyId_code: { companyId: demoCompany.id, code: 'BH-1' } },
    update: {},
    create: {
      companyId: demoCompany.id,
      code: 'BH-1',
      name: 'Bhopal Main Store',
      type: 'STORE',
      status: 'ACTIVE',
    },
  });

  const existingDemoAdmin = await prisma.employee.findUnique({
    where: { email: 'admin@malwademo.in' },
  });
  if (!existingDemoAdmin) {
    await prisma.employee.create({
      data: {
        companyId: demoCompany.id,
        employeeCode: 'DEMO-001',
        fullName: 'Demo Company Admin',
        email: 'admin@malwademo.in',
        phone: '9800000999',
        passwordHash: defaultPasswordHash,
        roleId: roleMap.get('COMPANY_ADMIN')!,
        status: 'ACTIVE',
        employeeSites: {
          create: {
            companyId: demoCompany.id,
            siteId: demoSite.id,
            isPrimary: true,
          },
        },
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
