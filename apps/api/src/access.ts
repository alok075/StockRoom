import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { HttpError, NotFoundError, ValidationError } from './errors.js';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  if (password.length < 15 || password.length > 256) throw new Error('Use 15 to 256 characters');
  const salt = randomBytes(16).toString('hex');
  return [salt, (await derive(password, salt)).toString('hex')].join(':');
}

function route(fn: RequestHandler): RequestHandler {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function permit(permission: string): RequestHandler {
  return (_req, res, next) => res.locals.permissions.includes(permission)
    ? next() : next(new HttpError(403, 'FORBIDDEN', 'Permission required'));
}

export function accessRouter(db: PrismaClient) {
  const api = Router();
  const unauthorized = () => new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Per-process limit for failed sign-ins, including concurrent attempts.
  const attempts = new Map<string, { count: number; until: number }>();
  api.post('/v1/auth/login', route(async (req, res) => {
    const { login, password } = req.body ?? {};
    if (typeof login !== 'string' || typeof password !== 'string' ||
        login.length > 254 || password.length > 256) throw unauthorized();
    const source = req.ip ?? 'unknown';
    const now = Date.now();
    if (attempts.size >= 1024) {
      for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    }
    let bucket = attempts.get(source);
    if (!bucket || bucket.until <= now) {
      if (attempts.size >= 1024) throw new HttpError(429, 'LIMIT', 'Try again later');
      bucket = { count: 0, until: now + 60_000 };
      attempts.set(source, bucket);
    }
    if (++bucket.count > 10) throw new HttpError(429, 'LIMIT', 'Try again later');
    const user = await db.employee.findUnique({ where: { login: login.trim().toLowerCase() } });
    const [salt, hex] = user?.passwordHash.split(':') ?? ['', ''];
    const key = await derive(password, salt);
    const expected = Buffer.from(hex, 'hex');
    if (!user?.isActive || expected.length !== key.length || !timingSafeEqual(expected, key)) {
      throw unauthorized();
    }
    bucket.count--;
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 8 * 3600_000);
    await db.session.create({ data: { digest: digest(token), employeeId: user.id, expiresAt } });
    res.json({ token, expiresAt });
  }));

  api.use(route(async (req, res, next) => {
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw unauthorized();
    const session = await db.session.findUnique({
      where: { digest: digest(token) },
      include: { employee: { include: { role: true, sites: { where: { site: { isActive: true } } } } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.employee.isActive) throw unauthorized();
    const { id, companyId, sites, role, login } = session.employee;
    const siteIds = sites.map(s => s.siteId).filter(id => !role.siteId || role.siteId === id);
    if (!siteIds.length) throw unauthorized();
    for (const supplied of [req.query.companyId, req.body?.companyId, req.get('x-company-id')]) {
      if (supplied !== undefined && supplied !== companyId) throw new NotFoundError();
    }
    res.locals.ledgerActor = { actorId: id, companyId, siteIds };
    res.locals.profile = { id, login, companyId, siteIds, role: role.name, permissions: role.permissions };
    res.locals.permissions = role.permissions;
    res.locals.digest = session.digest;
    next();
  }));

  api.get('/v1/auth/me', (_req, res) => { res.json(res.locals.profile); });
  api.post('/v1/auth/logout', route(async (_req, res) => {
    await db.session.deleteMany({ where: { digest: res.locals.digest } });
    res.sendStatus(204);
  }));
  api.get('/organisations/me', route(async (_req, res) => {
    res.json(await db.company.findUniqueOrThrow({ where: { id: res.locals.profile.companyId } }));
  }));
  api.get('/users', permit('users:read'), route(async (_req, res) => {
    res.json(await db.employee.findMany({
      where: { companyId: res.locals.profile.companyId },
      select: { id: true, login: true, roleId: true, isActive: true },
    }));
  }));
  api.post('/users/:id/deactivate', permit('users:manage'), route(async (req, res) => {
    const id = String(req.params.id);
    const { companyId } = res.locals.profile;
    await db.$transaction(async tx => {
      const changed = await tx.employee.updateMany({ where: { id, companyId }, data: { isActive: false } });
      if (!changed.count) throw new NotFoundError();
      await tx.session.deleteMany({ where: { employeeId: id, employee: { companyId } } });
    });
    res.sendStatus(204);
  }));
  api.get('/sites', route(async (_req, res) => {
    res.json(await db.site.findMany({ where: { companyId: res.locals.profile.companyId } }));
  }));
  api.get(['/items', '/v1/products'], route(async (req, res) => {
    const search = req.query.search ?? '';
    if (typeof search !== 'string') throw new ValidationError('Invalid search');
    const match = { contains: search, mode: 'insensitive' as const };
    res.json(await db.itemVariant.findMany({
      where: { companyId: res.locals.profile.companyId, OR: [{ code: match }, { name: match }] },
      orderBy: { code: 'asc' },
    }));
  }));
  api.get('/items/:id', route(async (req, res) => {
    const item = await db.itemVariant.findFirst({
      where: { id: String(req.params.id), companyId: res.locals.profile.companyId },
    });
    if (!item) throw new NotFoundError();
    res.json(item);
  }));
  api.get('/v1/stock', route(async (req, res) => {
    const { productId } = req.query;
    if (typeof productId !== 'string' || !productId) throw new ValidationError('Expected productId');
    const { companyId } = res.locals.profile;
    if (!await db.itemVariant.findFirst({ where: { companyId, id: productId } })) throw new NotFoundError();
    const rows = await db.movement.groupBy({
      by: ['siteId'], where: { companyId, itemVariantId: productId }, _sum: { quantity: true },
    });
    const totals = new Map(rows.map(row => [row.siteId, row._sum.quantity]));
    const sites = await db.site.findMany({ where: { companyId }, select: { id: true } });
    res.json({ productId, sites: sites.map(({ id }) => ({ siteId: id, quantity: totals.get(id) ?? 0 })) });
  }));
  return api;
}
