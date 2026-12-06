import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema.ts';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzleLocal } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import path from 'node:path';
import fs from 'node:fs';

const { Pool } = pg;

export const isLocalDatabase = process.env.DATABASE_MODE === 'local';

function buildPgPoolConfig(connectionString?: string): pg.PoolConfig {
  const base: pg.PoolConfig = {
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  };
  if (connectionString) {
    const hasSslMode = connectionString.includes('sslmode=');
    const needsSsl = !hasSslMode && connectionString.includes('neon.tech');
    return {
      ...base,
      connectionString,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }
  return {
    ...base,
    host: process.env.SQL_HOST || '127.0.0.1',
    port: Number(process.env.SQL_PORT || 5432),
    user: process.env.SQL_USER || 'postgres',
    password: process.env.SQL_PASSWORD || '',
    database: process.env.SQL_DB_NAME || 'postgres',
  };
}

const runtimeConnUrl = !isLocalDatabase ? process.env.DATABASE_URL : undefined;
const migrationConnUrl = !isLocalDatabase
  ? process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  : undefined;

export const pool = new Pool(buildPgPoolConfig(runtimeConnUrl));
pool.on('error', (err) => {
  console.error('Unexpected Postgres pool error:', err?.message || err);
});

const localDataPath = path.resolve(process.env.LOCAL_DB_PATH || '.local-data/postgres');
if (isLocalDatabase) fs.mkdirSync(localDataPath, { recursive: true });
const localClient = isLocalDatabase
  ? new PGlite(localDataPath)
  : null;
const localDb = localClient ? drizzleLocal(localClient, { schema }) : null;
export const db = localDb || drizzle(pool, { schema });

export async function initializeDatabase() {
  const migrationsFolder = path.resolve('drizzle');
  if (localDb) {
    await migrate(localDb, { migrationsFolder });
  } else if (migrationConnUrl) {
    const migrationPool = new Pool({ ...buildPgPoolConfig(migrationConnUrl), max: 2 });
    try {
      const migrationDb = drizzle(migrationPool, { schema });
      await migratePg(migrationDb, { migrationsFolder });
    } finally {
      await migrationPool.end();
    }
  } else {
    await migratePg(db as any, { migrationsFolder });
  }
}

let checkpointInFlight: Promise<void> | null = null;
let closingDb = false;

export async function checkpointLocalDb() {
  if (!localClient || closingDb) return;
  if (checkpointInFlight) return checkpointInFlight;
  checkpointInFlight = (async () => {
    try {
      await localClient.exec('CHECKPOINT;');
    } catch {
      // Ignore if closing or not yet ready
    } finally {
      checkpointInFlight = null;
    }
  })();
  return checkpointInFlight;
}

export async function closeDatabase() {
  closingDb = true;
  if (localClient) {
    if (checkpointInFlight) {
      try {
        await checkpointInFlight;
      } catch {
        // ignore
      }
    }
    try {
      await localClient.exec('CHECKPOINT;');
    } catch {
      // ignore checkpoint error during shutdown
    }
    try {
      await localClient.close();
    } catch {
      // ignore close error
    }
  } else {
    try {
      await pool.end();
    } catch {
      // ignore pool end error
    }
  }
}
