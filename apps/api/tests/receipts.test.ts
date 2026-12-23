import { hashPassword } from '../src/access.js';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import pg from 'pg';
import '../src/config.js';
import { createApp } from '../src/app.js';

interface PurchaseOrderLineResponse {
  id: string;
  itemVariantId: string;
  orderedQuantity: number;
  receivedQuantity: number;
  openQuantity: number;
}

interface PurchaseOrderResponse {
  id: string;
  companyId: string;
  siteId: string;
  orderNumber: string;
  supplierName: string;
  status: string;
  orderedTotal: number;
  receivedTotal: number;
  openTotal: number;
  lines: PurchaseOrderLineResponse[];
  receipts?: Array<{ id: string }>;
}

describe('POST /api/v1/receipts', () => {
  let baseUrl = '';
  let authorization = '';
  let otherAuth = '';
  let otherSite = '';
  let otherItem = '';
  const password = randomUUID();
  async function signIn(login: string) {
    const response = await fetch(baseUrl + '/api/v1/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    assert.equal(response.status, 200);
    return 'Bearer ' + (await response.json()).token;
  }
  let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
  let db: PrismaClient | undefined;
  let pgClient: pg.Client | undefined;
  let schemaName = '';
  let companyId = '';
  let otherCompanyId = '';
  let siteId = '';
  let itemVariantId = '';

  before(async () => {
    const dbUrl = new URL(process.env.LEDGER_TEST_URL || process.env.DATABASE_URL!);
    assert.ok(['localhost', '127.0.0.1'].includes(dbUrl.hostname), 'Local PostgreSQL required');

    schemaName = `receipts_${randomUUID().replaceAll('-', '')}`;
    pgClient = new pg.Client({ connectionString: dbUrl.href });
    await pgClient.connect();
    await pgClient.query(`CREATE SCHEMA ${schemaName}; SET search_path TO ${schemaName}`);

    const migrationsDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../prisma/migrations'
    );
    const migrationDirs = readdirSync(migrationsDir)
      .filter((name) => /^\d/.test(name))
      .sort();
    for (const dir of migrationDirs) {
      await pgClient.query(
        readFileSync(path.join(migrationsDir, dir, 'migration.sql'), 'utf8')
      );
    }

    dbUrl.searchParams.set('schema', schemaName);
    db = new PrismaClient({ datasourceUrl: dbUrl.href });

    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server!.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const company = await db.company.create({
      data: { name: 'Kashvi Test Co' },
    });
    companyId = company.id;

    const otherCompany = await db.company.create({
      data: { name: 'Other Apparel Co' },
    });
    otherCompanyId = otherCompany.id;

    const site = await db.site.create({
      data: { companyId, name: 'Palda Godown' },
    });
    siteId = site.id;

    const variant = await db.itemVariant.create({
      data: {
        companyId,
        code: `KRT-TEST-${Date.now()}`,
        name: 'Cotton Kurta Straight Maroon M',
      },
    });
    itemVariantId = variant.id;
    otherSite = (await db.site.create({ data: { companyId: otherCompanyId, name: 'Other' } })).id;
    otherItem = (await db.itemVariant.create({
      data: { companyId: otherCompanyId, name: 'Other', code: variant.code },
    })).id;
    for (const [tenant, site, login] of [[companyId, siteId, 'alpha'], [otherCompanyId, otherSite, 'beta']]) {
      const role = await db.staffRole.create({ data: {
        companyId: tenant, name: 'Operator', permissions: ['receiving', 'stock:write', 'users:read', 'users:manage'],
      } });
      await db.employee.create({ data: {
        companyId: tenant, roleId: role.id, login, passwordHash: await hashPassword(password),
        sites: { create: { site: { connect: { id: site } } } },
      } });
    }
    authorization = await signIn('alpha');
    otherAuth = await signIn('beta');
  });

  after(async () => {
    try {
      if (server) {
        await new Promise<void>((resolve, reject) => {
          server!.close((err) => (err ? reject(err) : resolve()));
        });
      }
    } finally {
      if (db) {
        await db.$disconnect();
      }
      if (pgClient) {
        try {
          if (schemaName) {
            await pgClient.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
          }
        } finally {
          await pgClient.end();
        }
      }
    }
  });

  it('allows a part receipt (3 of 5) leaving 2 open, and rejects an over-receipt', async () => {
    assert.ok(db);
    const createPoRes = await fetch(`${baseUrl}/api/v1/purchase-orders`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({
        companyId,
        siteId,
        orderNumber: `PO-${Date.now()}`,
        supplierName: 'Jaipur Print House',
        lines: [{ itemVariantId, orderedQuantity: 5 }],
      }),
    });
    assert.equal(createPoRes.status, 201);
    const createdPo = (await createPoRes.json()) as PurchaseOrderResponse;
    assert.equal(createdPo.status, 'OPEN');
    assert.equal(createdPo.lines.length, 1);
    assert.equal(createdPo.lines[0].orderedQuantity, 5);
    assert.equal(createdPo.lines[0].receivedQuantity, 0);
    assert.equal(createdPo.lines[0].openQuantity, 5);

    const poLineId = createdPo.lines[0].id;

    // 1. Part receipt: receive 3 of 5 ordered units
    const partReceiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({
        companyId,
        purchaseOrderId: createdPo.id,
        actorId: 'spoofed',
        supplierChallanNumber: 'CH-2026-001',
        season: 'FEST26',
        lines: [{ purchaseOrderLineId: poLineId, quantity: 3 }],
      }),
    });
    assert.equal(partReceiptRes.status, 201);
    const partReceiptBody = (await partReceiptRes.json()) as {
      receipt: { id: string; supplierChallanNumber: string; season: string };
      purchaseOrder: PurchaseOrderResponse;
    };
    assert.equal(partReceiptBody.receipt.supplierChallanNumber, 'CH-2026-001');
    assert.equal(partReceiptBody.receipt.season, 'FEST26');
    assert.equal(partReceiptBody.purchaseOrder.status, 'PARTIALLY_RECEIVED');
    assert.equal(partReceiptBody.purchaseOrder.lines[0].orderedQuantity, 5);
    assert.equal(partReceiptBody.purchaseOrder.lines[0].receivedQuantity, 3);
    assert.equal(partReceiptBody.purchaseOrder.lines[0].openQuantity, 2);
    assert.equal(partReceiptBody.purchaseOrder.openTotal, 2);

    // Confirm persisted state via GET endpoint
    const getPoRes = await fetch(
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${companyId}`, { headers: { authorization } }
    );
    assert.equal(getPoRes.status, 200);
    const fetchedPo = (await getPoRes.json()) as PurchaseOrderResponse;
    assert.equal(fetchedPo.lines[0].receivedQuantity, 3);
    assert.equal(fetchedPo.lines[0].openQuantity, 2);
    assert.equal(fetchedPo.receipts?.length, 1);

    // 2. Over-receipt attempt: receiving 3 more would total 6 > 5
    const overReceiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({
        companyId,
        purchaseOrderId: createdPo.id,
        supplierChallanNumber: 'CH-2026-002',
        lines: [{ purchaseOrderLineId: poLineId, quantity: 3 }],
      }),
    });
    assert.equal(overReceiptRes.status, 400);
    const overReceiptErr = (await overReceiptRes.json()) as {
      error: string;
      details?: { openQuantity: number; attemptedQuantity: number };
    };
    assert.equal(overReceiptErr.error, 'OVER_RECEIPT');
    assert.equal(overReceiptErr.details?.openQuantity, 2);
    assert.equal(overReceiptErr.details?.attemptedQuantity, 3);

    // Confirm over-receipt left PO quantities and receipt count unchanged
    const afterOverRes = await fetch(
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${companyId}`, { headers: { authorization } }
    );
    assert.equal(afterOverRes.status, 200);
    const afterOverPo = (await afterOverRes.json()) as PurchaseOrderResponse;
    assert.equal(afterOverPo.lines[0].receivedQuantity, 3);
    assert.equal(afterOverPo.lines[0].openQuantity, 2);
    assert.equal(afterOverPo.receipts?.length, 1);

    // 3. Receive remaining 2 units to complete the PO
    const finalReceiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({
        companyId,
        purchaseOrderId: createdPo.id,
        supplierChallanNumber: 'CH-2026-003',
        lines: [{ purchaseOrderLineId: poLineId, quantity: 2 }],
      }),
    });
    assert.equal(finalReceiptRes.status, 201);
    const finalBody = (await finalReceiptRes.json()) as {
      purchaseOrder: PurchaseOrderResponse;
    };
    assert.equal(finalBody.purchaseOrder.status, 'RECEIVED');
    assert.equal(finalBody.purchaseOrder.lines[0].receivedQuantity, 5);
    assert.equal(finalBody.purchaseOrder.lines[0].openQuantity, 0);
    assert.equal(finalBody.purchaseOrder.openTotal, 0);

    // 4. Ledger movements total 5 for this PO
    const movements = await db!.movement.findMany({
      where: { companyId, itemVariantId },
    });
    assert.equal(movements.length, 2);
    assert.equal(
      movements.reduce((sum, m) => sum + m.quantity, 0),
      5
    );

    const actor = await db.employee.findUniqueOrThrow({ where: { login: 'alpha' } });
    assert.equal(await db.movement.count({ where: { companyId, itemVariantId, actorId: actor.id } }), 2);

    // 5. Cross-company lookup returns 404
    const crossCompanyRes = await fetch(
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${otherCompanyId}`, { headers: { authorization } }
    );
    assert.equal(crossCompanyRes.status, 404);
  });
  it('isolates authenticated companies, stock, movements and purchasing', async () => {
    assert.ok(db);
    const sku = await db.itemVariant.create({ data: { companyId, code: 'independent', name: 'Test' } });
    const entry = { siteId, itemVariantId: sku.id, quantity: 8, type: 'RECEIPT', reason: 'delivery' };
    const other = { ...entry, siteId: otherSite, itemVariantId: otherItem, quantity: 713 };
    const request = (path: string, token = authorization, data?: object) =>
      fetch(baseUrl + '/api' + path, {
        method: data ? 'POST' : 'GET',
        headers: { authorization: token, 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
    for (const path of ['/items', '/sites', '/users', '/organisations/me', '/stock/movements',
      '/v1/stock', '/v1/auth/me', '/v1/purchase-orders/test']) {
      assert.equal((await request(path, '')).status, 401);
    }
    assert.equal((await request('/v1/receipts', '', {})).status, 401);
    assert.equal((await request('/v1/auth/login', '', { login: 'alpha', password: randomUUID() })).status, 401);
    const own = await request('/stock/movements', authorization, entry);
    assert.equal(own.status, 201);
    const posted = await request('/stock/movements', otherAuth, other);
    assert.equal(posted.status, 201);
    const movement = (await posted.json()).movement;
    const stock = await request('/v1/stock?productId=' + sku.id);
    assert.deepEqual((await stock.json()).sites, [{ siteId, quantity: 8 }]);
    const before = await db.movement.count();
    for (const path of ['/items/' + otherItem, '/items?companyId=' + otherCompanyId,
      '/stock/movements/' + movement.id, '/v1/stock?productId=' + otherItem,
      '/stock/balance?siteId=' + otherSite + '&itemVariantId=' + otherItem]) {
      const denied = await request(path);
      assert.equal(denied.status, 404);
      assert.doesNotMatch(await denied.text(), /713|beta/);
    }
    for (const field of [{ siteId: otherSite }, { itemVariantId: otherItem }, { companyId: otherCompanyId }]) {
      assert.equal((await request('/stock/movements', authorization, { ...entry, ...field })).status, 404);
    }
    assert.equal(await db.movement.count(), before);
    for (const path of ['/items', '/sites', '/users', '/v1/products?search=', '/stock/movements']) {
      const rows = await (await request(path)).json();
      assert.ok(rows.length);
      assert.ok(rows.every((row: any) => path === '/users' ? row.login === 'alpha' && !row.passwordHash : row.companyId === companyId));
    }
    const order = await (await request('/v1/purchase-orders', otherAuth, {
      siteId: otherSite, supplierName: 'Test', orderNumber: 'B1',
      lines: [{ itemVariantId: otherItem, orderedQuantity: 5 }],
    })).json();
    assert.ok(order.id);
    const visible = await (await request('/v1/purchase-orders')).json();
    assert.ok(!visible.some((row: { id: string }) => row.id === order.id));
    const ownOrders = await (await request('/v1/purchase-orders', otherAuth)).json();
    assert.equal(ownOrders[0].id, order.id);
    assert.ok((await (await request('/v1/auth/me')).json()).permissions.includes('receiving'));
    assert.equal((await request('/v1/purchase-orders/' + order.id)).status, 404);
    assert.equal((await request('/v1/receipts', authorization, {
      purchaseOrderId: order.id, supplierChallanNumber: 'bad', season: 'AW26',
      lines: [{ purchaseOrderLineId: order.lines[0].id, quantity: 1 }],
    })).status, 404);
    assert.equal(await db.receipt.count({ where: { companyId: otherCompanyId } }), 0);
    const beta = (await (await request('/v1/auth/me', otherAuth)).json()).id;
    assert.equal((await request('/users/' + beta + '/deactivate', authorization, {})).status, 404);
    const spoof = await fetch(baseUrl + '/api/sites', { headers: { authorization, 'x-company-id': otherCompanyId } });
    assert.equal(spoof.status, 404);
    await db.staffRole.updateMany({ where: { companyId: otherCompanyId }, data: { permissions: ['users:manage'] } });
    assert.equal((await request('/stock/movements', otherAuth, other)).status, 403);
    assert.equal((await request('/users/' + beta + '/deactivate', otherAuth, {})).status, 204);
    assert.equal(await db.session.count({ where: { employeeId: beta } }), 0);
    assert.equal((await request('/v1/auth/me', otherAuth)).status, 401);
    const temporary = await signIn('alpha');
    assert.equal((await request('/v1/auth/logout', temporary, {})).status, 204);
    assert.equal((await request('/v1/auth/me', temporary)).status, 401);
  });

  it('expires bearer tokens and blocks assignments across company boundaries', async () => {
    assert.ok(db);
    const token = await signIn('alpha');
    const digest = createHash('sha256').update(token.slice(7)).digest('hex');
    const session = await db.session.update({ where: { digest }, data: { expiresAt: new Date(0) } });
    const response = await fetch(baseUrl + '/api/v1/auth/me', { headers: { authorization: token } });
    assert.equal(response.status, 401);
    await assert.rejects(db.employeeSite.create({
      data: { employeeId: session.employeeId, companyId, siteId: otherSite },
    }), { code: 'P2003' });
  });

  it('auto-approves matching counts and only adjusts stock after approving a difference', async () => {
    assert.ok(db);
    const item = await db.itemVariant.create({
      data: { companyId, code: `COUNT-${Date.now()}`, name: 'Count test item' },
    });
    const stock = { siteId, itemVariantId: item.id };
    const receipt = await fetch(`${baseUrl}/api/stock/movements`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ ...stock, type: 'RECEIPT', quantity: 5, reason: 'test stock' }),
    });
    assert.equal(receipt.status, 201);

    const movementCount = await db.movement.count({ where: stock });
    const matchingResponse = await fetch(`${baseUrl}/api/v1/inventory-counts`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ ...stock, countedQuantity: 5 }),
    });
    assert.equal(matchingResponse.status, 201);
    const matchingCount = await matchingResponse.json();
    assert.equal(matchingCount.status, 'APPROVED');
    assert.equal(matchingCount.systemQuantity, 5);
    assert.equal(await db.movement.count({ where: stock }), movementCount);

    const pendingResponse = await fetch(`${baseUrl}/api/v1/inventory-counts`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ ...stock, countedQuantity: 3 }),
    });
    assert.equal(pendingResponse.status, 201);
    const pendingCount = await pendingResponse.json();
    assert.equal(pendingCount.status, 'PENDING');
    assert.equal(pendingCount.systemQuantity, 5);
    assert.equal(await db.movement.count({ where: stock }), movementCount);

    const approvalResponse = await fetch(
      `${baseUrl}/api/v1/inventory-counts/${pendingCount.id}/approve`,
      { method: 'POST', headers: { authorization } },
    );
    assert.equal(approvalResponse.status, 200);
    const approval = await approvalResponse.json();
    assert.equal(approval.inventoryCount.status, 'APPROVED');
    assert.equal(approval.movement.type, 'ADJUSTMENT');
    assert.equal(approval.movement.quantity, -2);
    assert.equal(approval.movement.reference, pendingCount.id);
    assert.equal(approval.balance, 3);
    assert.equal(await db.movement.count({ where: stock }), movementCount + 1);

    const duplicateApproval = await fetch(
      `${baseUrl}/api/v1/inventory-counts/${pendingCount.id}/approve`,
      { method: 'POST', headers: { authorization } },
    );
    assert.equal(duplicateApproval.status, 409);
    assert.equal(await db.movement.count({ where: stock }), movementCount + 1);
  });
});
