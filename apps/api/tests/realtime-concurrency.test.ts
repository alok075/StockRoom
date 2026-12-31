import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import pg from 'pg';
import { io as createClient, type Socket } from 'socket.io-client';
import '../src/config.js';
import { hashPassword } from '../src/access.js';
import { createApp } from '../src/app.js';
import {
  attachRealtime,
  type RealtimeServer,
  type StockUpdateHandler,
  type StockUpdatedEvent,
} from '../src/realtime.js';

function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function connectSocket(baseUrl: string, token?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      auth: token ? { token } : undefined,
      reconnection: false,
      transports: ['websocket'],
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Timed out connecting socket'));
    }, 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
  });
}

describe('Socket.io realtime updates and 50-parallel-entry concurrency', () => {
  const password = randomUUID();
  let baseUrl = '';
  let server: HttpServer | undefined;
  let realtime: RealtimeServer | undefined;
  let db: PrismaClient | undefined;
  let pgClient: pg.Client | undefined;
  let schemaName = '';
  let companyId = '';
  let otherCompanyId = '';
  let siteId = '';
  let itemVariantId = '';
  let tokenA = '';
  let tokenB = '';

  async function signIn(login: string): Promise<string> {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    assert.equal(response.status, 200);
    const data = (await response.json()) as { token: string };
    return data.token;
  }

  before(async () => {
    const dbUrl = new URL(process.env.LEDGER_TEST_URL || process.env.DATABASE_URL!);
    assert.ok(['localhost', '127.0.0.1'].includes(dbUrl.hostname), 'Local PostgreSQL required');

    schemaName = `realtime_${randomUUID().replaceAll('-', '')}`;
    pgClient = new pg.Client({ connectionString: dbUrl.href });
    await pgClient.connect();
    await pgClient.query(`CREATE SCHEMA ${schemaName}; SET search_path TO ${schemaName}`);

    const migrationsDir = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../prisma/migrations'
    );
    for (const dir of readdirSync(migrationsDir).filter((name) => /^\d/.test(name)).sort()) {
      await pgClient.query(readFileSync(path.join(migrationsDir, dir, 'migration.sql'), 'utf8'));
    }

    dbUrl.searchParams.set('schema', schemaName);
    db = new PrismaClient({ datasourceUrl: dbUrl.href });

    let onStockUpdated: StockUpdateHandler | undefined;
    const app = createApp(db, {
      onStockUpdated: (event) => onStockUpdated?.(event),
    });
    server = createServer(app);
    realtime = attachRealtime(server, db);
    onStockUpdated = realtime.emitStockUpdated;

    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => {
        const address = server!.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });

    const companyA = await db.company.create({ data: { name: 'Alpha Co' } });
    const companyB = await db.company.create({ data: { name: 'Beta Co' } });
    companyId = companyA.id;
    otherCompanyId = companyB.id;

    const siteA = await db.site.create({ data: { companyId, name: 'Main Godown' } });
    const siteB = await db.site.create({ data: { companyId: otherCompanyId, name: 'Beta Godown' } });
    siteId = siteA.id;

    const itemA = await db.itemVariant.create({
      data: { companyId, code: 'CONC-001', name: 'Concurrency Test Item' },
    });
    await db.itemVariant.create({
      data: { companyId: otherCompanyId, code: 'CONC-001', name: 'Beta Item' },
    });
    itemVariantId = itemA.id;

    for (const [tenant, site, login] of [
      [companyId, siteA.id, 'alpha'],
      [otherCompanyId, siteB.id, 'beta'],
    ]) {
      const role = await db.staffRole.create({
        data: {
          companyId: tenant,
          name: 'Operator',
          permissions: ['receiving', 'stock:write', 'users:read', 'users:manage'],
        },
      });
      await db.employee.create({
        data: {
          companyId: tenant,
          roleId: role.id,
          login,
          passwordHash: await hashPassword(password),
          sites: { create: { site: { connect: { id: site } } } },
        },
      });
    }

    tokenA = await signIn('alpha');
    tokenB = await signIn('beta');
  });

  after(async () => {
    try {
      if (realtime) {
        await new Promise<void>((resolve) => {
          realtime!.io.close(() => resolve());
        });
      }
    } finally {
      if (db) await db.$disconnect();
      if (pgClient) {
        try {
          if (schemaName) await pgClient.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
        } finally {
          await pgClient.end();
        }
      }
    }
  });

  it('rejects unauthenticated socket connections and emits realtime:ping to authenticated clients', async () => {
    await assert.rejects(connectSocket(baseUrl), /UNAUTHORIZED/);

    const socketA = await connectSocket(baseUrl, tokenA);
    try {
      const ping = await new Promise<{ ok: boolean; companyId: string }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for realtime:ping')), 5000);
        const client = createClient(baseUrl, {
          auth: { token: tokenA },
          reconnection: false,
          transports: ['websocket'],
        });
        client.once('realtime:ping', (payload: { ok: boolean; companyId: string }) => {
          clearTimeout(timer);
          client.disconnect();
          resolve(payload);
        });
        client.once('connect_error', (err) => {
          clearTimeout(timer);
          client.disconnect();
          reject(err);
        });
      });

      assert.equal(ping.ok, true);
      assert.equal(ping.companyId, companyId);
    } finally {
      socketA.disconnect();
    }
  });

  it('handles 50 parallel entries on one item with stock equal to sum of movements and isolates Socket.io rooms', async () => {
    assert.ok(db);

    const socketA = await connectSocket(baseUrl, tokenA);
    const socketB = await connectSocket(baseUrl, tokenB);

    const eventsA: StockUpdatedEvent[] = [];
    const eventsB: StockUpdatedEvent[] = [];
    socketA.on('stock:updated', (event: StockUpdatedEvent) => eventsA.push(event));
    socketB.on('stock:updated', (event: StockUpdatedEvent) => eventsB.push(event));

    try {
      const quantities = Array.from({ length: 50 }, (_, index) => (index % 3) + 1);
      const expectedTotal = quantities.reduce((sum, qty) => sum + qty, 0);

      const responses = await Promise.all(
        quantities.map((quantity, index) =>
          fetch(`${baseUrl}/api/stock/movements`, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${tokenA}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              siteId,
              itemVariantId,
              type: 'RECEIPT',
              quantity,
              reason: `parallel-${index + 1}`,
            }),
          })
        )
      );

      assert.equal(responses.length, 50);
      assert.ok(
        responses.every((res) => res.status === 201),
        'All 50 parallel movement requests should return 201'
      );

      // Allow socket delivery queue to drain
      await new Promise<void>((resolve) => {
        const deadline = Date.now() + 5000;
        const check = () => {
          if (eventsA.length >= 50 || Date.now() >= deadline) return resolve();
          setTimeout(check, 25);
        };
        check();
      });

      const aggregate = await db.movement.aggregate({
        where: { companyId, siteId, itemVariantId },
        _sum: { quantity: true },
        _count: { id: true },
      });
      const movementSum = aggregate._sum.quantity ?? 0;

      assert.equal(aggregate._count.id, 50);
      assert.equal(movementSum, expectedTotal);

      const balanceRes = await fetch(
        `${baseUrl}/api/stock/balance?siteId=${siteId}&itemVariantId=${itemVariantId}`,
        { headers: { authorization: `Bearer ${tokenA}` } }
      );
      assert.equal(balanceRes.status, 200);
      const balanceBody = (await balanceRes.json()) as { quantity: number };
      assert.equal(balanceBody.quantity, movementSum);

      const stockRes = await fetch(
        `${baseUrl}/api/v1/stock?productId=${itemVariantId}`,
        { headers: { authorization: `Bearer ${tokenA}` } }
      );
      assert.equal(stockRes.status, 200);
      const stockBody = (await stockRes.json()) as {
        sites: Array<{ siteId: string; quantity: number }>;
      };
      const siteStock = stockBody.sites.find((s) => s.siteId === siteId);
      assert.equal(siteStock?.quantity, movementSum);

      assert.equal(eventsA.length, 50);
      assert.ok(
        eventsA.every(
          (event) =>
            event.companyId === companyId &&
            event.siteId === siteId &&
            event.itemVariantId === itemVariantId
        )
      );
      assert.equal(eventsB.length, 0, 'Other company must not receive stock:updated events');

      // Also verify PO receipt emits stock:updated after commit
      const poRes = await fetch(`${baseUrl}/api/v1/purchase-orders`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${tokenA}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          siteId,
          orderNumber: 'PO-RT-1',
          supplierName: 'Test Supplier',
          lines: [{ itemVariantId, orderedQuantity: 4 }],
        }),
      });
      assert.equal(poRes.status, 201);
      const po = (await poRes.json()) as { id: string; lines: Array<{ id: string }> };

      const receiptEventPromise = waitForEvent<StockUpdatedEvent>(socketA, 'stock:updated');
      const receiptRes = await fetch(`${baseUrl}/api/v1/receipts`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${tokenA}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          purchaseOrderId: po.id,
          supplierChallanNumber: 'CH-RT-1',
          season: 'AW26',
          lines: [{ purchaseOrderLineId: po.lines[0].id, quantity: 4 }],
        }),
      });
      assert.equal(receiptRes.status, 201);
      const receiptEvent = await receiptEventPromise;
      assert.equal(receiptEvent.companyId, companyId);
      assert.equal(receiptEvent.siteId, siteId);
      assert.equal(receiptEvent.itemVariantId, itemVariantId);

      // Final stock still equals sum of all movements
      const finalAggregate = await db.movement.aggregate({
        where: { companyId, siteId, itemVariantId },
        _sum: { quantity: true },
      });
      const finalBalanceRes = await fetch(
        `${baseUrl}/api/stock/balance?siteId=${siteId}&itemVariantId=${itemVariantId}`,
        { headers: { authorization: `Bearer ${tokenA}` } }
      );
      const finalBalance = (await finalBalanceRes.json()) as { quantity: number };
      assert.equal(finalBalance.quantity, finalAggregate._sum.quantity);
      assert.equal(finalBalance.quantity, expectedTotal + 4);
      assert.equal(eventsB.length, 0);
    } finally {
      socketA.disconnect();
      socketB.disconnect();
    }
  });
});
