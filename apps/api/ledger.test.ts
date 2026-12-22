import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import express from 'express';
import pg from 'pg';
import { PrismaClient } from '@prisma/client';
import { ledgerRouter } from './src/ledgerRoutes.js';
import './src/config.js';

test('ledger HTTP and PostgreSQL integration', async t => {
  const url = new URL(process.env.LEDGER_TEST_URL || process.env.DATABASE_URL!);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Local PostgreSQL required');
  const schema = 'ledger_' + randomUUID().replaceAll('-', '');
  const client = new pg.Client({ connectionString: url.href });
  await client.connect();
  t.after(async () => {
    try { await client.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE'); }
    finally { await client.end(); }
  });
  await client.query('CREATE SCHEMA ' + schema + '; SET search_path TO ' + schema);
  for (const name of readdirSync('prisma/migrations').filter(n => /^\d/.test(n)).sort()) {
    await client.query(readFileSync('prisma/migrations/' + name + '/migration.sql', 'utf8'));
  }
  url.searchParams.set('schema', schema);
  const db = new PrismaClient({ datasourceUrl: url.href });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.headers.authorization === 'Bearer test') {
      res.locals.ledgerActor = { companyId: 'a', siteIds: ['s'], actorId: 'user' };
    }
    next();
  });
  app.use(ledgerRouter(db));
  const server = app.listen(0, '127.0.0.1');
  try {
    for (const id of ['a', 'b']) {
      await db.company.create({ data: { id, name: id,
        sites: { create: { id: id === 'a' ? 's' : 'other', name: id } },
        itemVariants: { create: { id, code: id, name: id } },
      } });
    }
    await db.location.create({ data: { siteId: 'other', id: 'foreign', name: 'rack' } });
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    async function call(path: string, data?: object, auth = true) {
      const response = await fetch('http://127.0.0.1:' + (address as {port:number}).port + path, {
        method: data ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: auth ? 'Bearer test' : '' },
        body: JSON.stringify(data),
      });
      return { status: response.status, body: await response.json() };
    }
    const receipt = { siteId: 's', itemVariantId: 'a', type: 'RECEIPT', quantity: 1, reason: 'delivery' };
    const post = (data: object) => call('/movements', { ...receipt, ...data });
    assert.equal((await call('/movements', undefined, false)).status, 401);
    for (const quantity of [0, -1, 1.5, '1']) assert.equal((await post({ quantity })).status, 400);
    assert.equal((await post({ companyId: 'b' })).status, 400);
    assert.equal((await post({ itemVariantId: 'b' })).status, 404);
    assert.equal((await post({ locationId: 'foreign' })).status, 404);
    const foreign = await db.movement.create({ data: {
      ...receipt, companyId: 'b', siteId: 'other', itemVariantId: 'b',
      type: 'RECEIPT', actorId: 'user-b', quantity: 731,
    } });
    for (const path of [
      '/balance?siteId=other&itemVariantId=b&companyId=b',
      '/balance?siteId=s&itemVariantId=b',
      '/movements/' + foreign.id + '?companyId=b',
    ]) {
      const denied = await call(path);
      assert.equal(denied.status, 404);
      assert.doesNotMatch(JSON.stringify(denied.body), /731|user-b/);
    }
    assert.deepEqual((await call('/movements?companyId=b')).body, []);
    assert.equal((await call('/movements/' + foreign.id + '/reverse', { reason: 'error' })).status, 404);
    assert.equal((await post({ siteId: 'other' })).status, 404);
    assert.equal(await db.movement.count(), 1);
    // BRD R2 allows balance reads across the company, with writes limited to assigned sites.
    await db.site.create({ data: { id: 's2', companyId: 'a', name: 'Second store' } });
    const remote = await db.movement.create({ data: {
      ...receipt, companyId: 'a', siteId: 's2', actorId: 'second-user', type: 'RECEIPT', quantity: 7,
    } });
    const read = await call('/balance?siteId=s2&itemVariantId=a');
    assert.equal(read.status, 200);
    assert.equal(read.body.quantity, 7);
    assert.equal((await post({ siteId: 's2' })).status, 404);
    assert.equal((await call('/movements/' + remote.id + '/reverse', { reason: 'error' })).status, 404);
    assert.equal(await db.movement.count({ where: { siteId: 's2' } }), 1);
    const responses = await Promise.all(Array.from({ length: 50 }, () => post({})));
    assert.ok(responses.every(r => r.status === 201));
    const balance = async () => (await call('/balance?siteId=s&itemVariantId=a')).body.quantity;
    assert.equal(await balance(), 50);
    const dispatch = () => post({ type: 'DISPATCH', quantity: -40 });
    const pair = await Promise.all([dispatch(), dispatch()]);
    assert.deepEqual(pair.map(r => r.status).sort(), [201, 409]);
    assert.equal(await balance(), 10);
    const path = '/movements/' + pair.find(r => r.status === 201)!.body.movement.id;
    assert.equal((await call(path)).body.actorId, 'user');
    const reverse = () => call(path + '/reverse', { reason: 'error' });
    assert.equal((await reverse()).status, 201);
    assert.equal((await reverse()).status, 409);
    assert.equal(await balance(), 50);
    assert.equal((await post({ type: 'ADJUSTMENT', quantity: -2 })).body.balance, 48);
    assert.equal((await call('/movements?limit=2')).body.length, 2);
    await assert.rejects(client.query('DELETE FROM movements'), /immutable/);
    await assert.rejects(client.query('UPDATE movements SET quantity=2'), /immutable/);
  } finally {
    server.close();
    await db.$disconnect();
  }
});
