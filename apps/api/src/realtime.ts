import { createHash } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import type { PrismaClient } from '@prisma/client';
import { Server, type Socket } from 'socket.io';
import { prisma as defaultPrisma } from './db.js';
import type { Actor } from './ledger.js';

export interface StockUpdatedEvent {
  companyId: string;
  siteId: string;
  itemVariantId: string;
  balance?: number;
  movementId?: string;
}

export type StockUpdateHandler = (event: StockUpdatedEvent) => void;

export interface RealtimeServer {
  io: Server;
  emitStockUpdated: StockUpdateHandler;
}

interface AuthenticatedSocket extends Socket {
  data: {
    actor?: Actor;
  };
}

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export function companyRoom(companyId: string): string {
  return `company:${companyId}`;
}

function extractToken(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  return /^(?:Bearer\s+)?([a-f0-9]{64})$/i.exec(raw.trim())?.[1];
}

function corsOrigin(): boolean | string[] {
  const configured = process.env.CORS_ORIGIN?.trim();
  if (!configured) return true;
  const origins = configured
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length ? origins : true;
}

/**
 * Attaches an authenticated, company-scoped Socket.io server to an existing HTTP server.
 */
export function attachRealtime(
  httpServer: HttpServer,
  db: PrismaClient = defaultPrisma
): RealtimeServer {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin(),
      credentials: true,
    },
  });

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token =
        extractToken(socket.handshake.auth?.token) ??
        extractToken(socket.handshake.headers.authorization);
      if (!token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const session = await db.session.findUnique({
        where: { digest: digest(token) },
        include: {
          employee: {
            include: {
              role: true,
              sites: { where: { site: { isActive: true } } },
            },
          },
        },
      });

      if (!session || session.expiresAt <= new Date() || !session.employee.isActive) {
        return next(new Error('UNAUTHORIZED'));
      }

      const { id, companyId, sites, role } = session.employee;
      const siteIds = sites
        .map((s) => s.siteId)
        .filter((siteId) => !role.siteId || role.siteId === siteId);
      if (!siteIds.length) {
        return next(new Error('UNAUTHORIZED'));
      }

      socket.data.actor = { actorId: id, companyId, siteIds };
      next();
    } catch (err) {
      next(err instanceof Error ? err : new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const actor = socket.data.actor;
    if (!actor) {
      socket.disconnect(true);
      return;
    }

    void socket.join(companyRoom(actor.companyId));
    socket.emit('realtime:ping', {
      ok: true,
      companyId: actor.companyId,
      time: new Date().toISOString(),
    });
  });

  const emitStockUpdated: StockUpdateHandler = (event) => {
    io.to(companyRoom(event.companyId)).emit('stock:updated', event);
  };

  return { io, emitStockUpdated };
}
