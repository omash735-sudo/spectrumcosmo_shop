import { neon, neonConfig, Pool, NeonQueryFunction } from '@neondatabase/serverless';

export type DatabaseClient = NeonQueryFunction<false, false>;

export interface TransactionClient {
  query: (text: string, params?: any[]) => Promise<{ rows: any[] }>;
}

export interface DatabaseConfig {
  connectionString: string;
  queryTimeoutMs?: number;
  enableQueryLogging?: boolean;
  slowQueryThresholdMs?: number;
}

function getConnectionString(): string {
  return process.env.POSTGRES_URL || process.env.DATABASE_URL || '';
}

const DEFAULT_CONFIG: DatabaseConfig = {
  connectionString: getConnectionString(),
  queryTimeoutMs: 30000,
  enableQueryLogging: process.env.NODE_ENV === 'development',
  slowQueryThresholdMs: 1000,
};

neonConfig.poolQueryViaFetch = true;

let sqlClient: DatabaseClient | null = null;
let poolClient: Pool | null = null;
let activeQueries = 0;
let totalQueries = 0;

export function getDb(): DatabaseClient {
  if (!sqlClient) {
    const conn = getConnectionString();
    if (!conn) {
      throw new Error('POSTGRES_URL or DATABASE_URL environment variable is not set');
    }
    DEFAULT_CONFIG.connectionString = conn;
    sqlClient = neon(conn);
  }
  return sqlClient;
}

export function getPool(): Pool {
  if (!poolClient) {
    const conn = getConnectionString();
    if (!conn) {
      throw new Error('POSTGRES_URL or DATABASE_URL environment variable is not set');
    }
    DEFAULT_CONFIG.connectionString = conn;
    poolClient = new Pool({ connectionString: conn });
  }
  return poolClient;
}

export async function withTransaction<T>(
  callback: (client: TransactionClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback failure if connection already dropped
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function healthCheck(): Promise<{
  status: 'healthy' | 'unhealthy';
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  try {
    const dbClient = getDb();
    await dbClient`SELECT 1 as connected`;
    return { status: 'healthy', latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

export async function queryOne<T = any>(
  strings: TemplateStringsArray,
  ...values: any[]
): Promise<T | null> {
  const rows = await queryMany<T>(strings, ...values);
  return rows[0] ?? null;
}

export async function queryMany<T = any>(
  strings: TemplateStringsArray,
  ...values: any[]
): Promise<T[]> {
  const start = Date.now();
  activeQueries++;
  totalQueries++;
  try {
    const dbClient = getDb();
    const rows = (await dbClient(strings, ...values)) as T[];
    const duration = Date.now() - start;
    if (
      DEFAULT_CONFIG.enableQueryLogging &&
      duration > (DEFAULT_CONFIG.slowQueryThresholdMs ?? 1000)
    ) {
      console.warn(`Slow query: ${duration}ms`);
    }
    return rows;
  } finally {
    activeQueries--;
  }
}

export async function queryAsArray<T = any>(
  strings: TemplateStringsArray,
  ...values: any[]
): Promise<T[]> {
  return queryMany<T>(strings, ...values);
}

export function getPoolStatus() {
  return {
    httpInitialized: sqlClient !== null,
    poolInitialized: poolClient !== null,
    activeQueries,
    totalQueries,
    hasConnectionString: Boolean(getConnectionString()),
  };
}

export const db = {
  get: getDb,
  pool: getPool,
  withTransaction,
  queryOne,
  queryMany,
  queryAsArray,
  healthCheck,
  getPoolStatus,
};

export default db;
