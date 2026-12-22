import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
  let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
  let db: PrismaClient | undefined;
  let pgClient: pg.Client | undefined;
  let schemaName = '';
  let companyId = '';
  let otherCompanyId = '';
  let siteId = '';
  let itemVariantId = '';

  before(async () => {
    const dbUrl = new URL(process.env.DATABASE_URL!);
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
    const createPoRes = await fetch(`${baseUrl}/api/v1/purchase-orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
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
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        companyId,
        purchaseOrderId: createdPo.id,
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
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${companyId}`
    );
    assert.equal(getPoRes.status, 200);
    const fetchedPo = (await getPoRes.json()) as PurchaseOrderResponse;
    assert.equal(fetchedPo.lines[0].receivedQuantity, 3);
    assert.equal(fetchedPo.lines[0].openQuantity, 2);
    assert.equal(fetchedPo.receipts?.length, 1);

    // 2. Over-receipt attempt: receiving 3 more would total 6 > 5
    const overReceiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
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
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${companyId}`
    );
    assert.equal(afterOverRes.status, 200);
    const afterOverPo = (await afterOverRes.json()) as PurchaseOrderResponse;
    assert.equal(afterOverPo.lines[0].receivedQuantity, 3);
    assert.equal(afterOverPo.lines[0].openQuantity, 2);
    assert.equal(afterOverPo.receipts?.length, 1);

    // 3. Receive remaining 2 units to complete the PO
    const finalReceiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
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

    // 5. Cross-company lookup returns 404
    const crossCompanyRes = await fetch(
      `${baseUrl}/api/v1/purchase-orders/${createdPo.id}?companyId=${otherCompanyId}`
    );
    assert.equal(crossCompanyRes.status, 404);
  });
});
