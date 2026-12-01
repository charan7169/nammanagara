import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';
import { logger } from '../utils/logger';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
  allowExitOnIdle: true,
  ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
});

pool.on('error', (err: Error) => {
  logger.error('Unexpected PostgreSQL pool error', { error: err.message });
});

/**
 * Verifies database connectivity on application startup.
 */
export async function testConnection(): Promise<Date> {
  const client = await pool.connect();
  try {
    const result = await client.query<{ now: Date }>('SELECT NOW() AS now');
    const serverTime = result.rows[0].now;
    logger.info(`PostgreSQL connected successfully (server time: ${serverTime.toISOString()})`);
    return serverTime;
  } finally {
    client.release();
  }
}

/**
 * Executes a parameterized SQL query against the shared connection pool.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  try {
    const result = await pool.query<T>(text, params);
    const durationMs = Date.now() - start;

    if (durationMs > 500) {
      logger.warn('Slow database query detected', {
        durationMs,
        rows: result.rowCount,
      });
    }

    return result;
  } catch (err) {
    logger.error('Database query failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/**
 * Acquires a dedicated client from the pool for transactional operations.
 */
export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

/**
 * Drains and closes the PostgreSQL connection pool during graceful shutdown.
 */
export async function closePool(): Promise<void> {
  await pool.end();
  logger.info('PostgreSQL connection pool closed');
}
