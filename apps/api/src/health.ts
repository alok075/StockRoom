import { Redis } from 'ioredis';
import { Pool } from 'pg';
import { config } from './config.js';

export type DependencyStatus = 'connected' | 'unavailable';

export interface HealthReport {
  status: 'ok';
  service: string;
  nodeVersion: string;
  timestamp: string;
  dependencies: {
    postgres: DependencyStatus;
    redis: DependencyStatus;
  };
}

/**
 * Checks PostgreSQL connectivity using a short-timeout query.
 */
async function checkPostgres(): Promise<DependencyStatus> {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    connectionTimeoutMillis: 1500,
  });
  pool.on('error', () => {
    // Prevent unhandled pool errors from crashing health checks.
  });

  try {
    await pool.query('SELECT 1');
    return 'connected';
  } catch {
    return 'unavailable';
  } finally {
    await pool.end().catch(() => undefined);
  }
}

/**
 * Checks Redis connectivity with a single short-timeout ping.
 */
async function checkRedis(): Promise<DependencyStatus> {
  const redis = new Redis(config.redisUrl, {
    lazyConnect: true,
    connectTimeout: 1500,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });
  redis.on('error', () => {
    // Prevent unhandled socket errors when Redis is offline.
  });

  try {
    await redis.connect();
    const pong = await redis.ping();
    return pong === 'PONG' ? 'connected' : 'unavailable';
  } catch {
    return 'unavailable';
  } finally {
    redis.disconnect();
  }
}

/**
 * Builds the API health payload including runtime and backing service states.
 */
export async function getHealthReport(): Promise<HealthReport> {
  const [postgres, redis] = await Promise.all([checkPostgres(), checkRedis()]);

  return {
    status: 'ok',
    service: 'stockroom-api',
    nodeVersion: process.version,
    timestamp: new Date().toISOString(),
    dependencies: {
      postgres,
      redis,
    },
  };
}
