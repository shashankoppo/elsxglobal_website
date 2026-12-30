/**
 * Parameterized read-only query runner for provisioned managed databases.
 * Tenant isolation is enforced by the caller (owner user_id). Secrets never leave this module.
 */

import { Client } from 'pg';
import { DomainError } from '@/lib/modules/errors';

const SELECT_ONLY = /^\s*select\b/i;
const FORBIDDEN = /\b(insert|update|delete|drop|alter|truncate|grant|revoke|create|copy|execute|call|do)\b/i;

export function assertReadOnlySql(sql: string): string {
  const text = String(sql || '').trim();
  if (!text) throw new DomainError('validation', 'SQL is required', 400);
  if (text.includes(';')) throw new DomainError('validation', 'Only a single statement is allowed', 400);
  if (!SELECT_ONLY.test(text) || FORBIDDEN.test(text)) {
    throw new DomainError('validation', 'Only parameterized SELECT queries are allowed', 400);
  }
  return text;
}

export async function runTenantReadOnlyQuery(opts: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  sql: string;
  params?: unknown[];
}): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
  const sql = assertReadOnlySql(opts.sql);
  const params = Array.isArray(opts.params) ? opts.params.slice(0, 20) : [];
  const client = new Client({
    host: opts.host,
    port: opts.port,
    database: opts.database,
    user: opts.user,
    password: opts.password,
    connectionTimeoutMillis: 4000,
    statement_timeout: 5000,
  });
  try {
    await client.connect();
    const result = await client.query(sql, params);
    return { rows: (result.rows || []) as Record<string, unknown>[], rowCount: result.rowCount || 0 };
  } catch {
    throw new DomainError('unavailable', 'The database did not run that query', 503);
  } finally {
    await client.end().catch(() => undefined);
  }
}

const METER_SQL =
  'SELECT (SELECT count(*)::bigint FROM pg_stat_activity WHERE datname = current_database()) AS connections, pg_database_size(current_database())::bigint AS storage_bytes';
const STORAGE_SQL = 'SELECT pg_database_size(current_database())::bigint AS storage_bytes';
const CONNECTIONS_SQL =
  'SELECT count(*)::bigint AS connections FROM pg_stat_activity WHERE datname = current_database()';

function finiteCount(value: unknown): number | null {
  const next = Number(value);
  if (!Number.isFinite(next) || next < 0) return null;
  return Math.trunc(next);
}

export async function probeTenantDatabaseMeters(opts: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}): Promise<{ connections: number | null; storageBytes: number | null; queryLatencyMs: number | null } | null> {
  const client = new Client({
    host: opts.host,
    port: opts.port,
    database: opts.database,
    user: opts.user,
    password: opts.password,
    connectionTimeoutMillis: 4000,
    statement_timeout: 5000,
  });
  try {
    await client.connect();
    const started = Date.now();
    let connections: number | null = null;
    let storageBytes: number | null = null;
    try {
      const result = await client.query(METER_SQL);
      const row = (result.rows?.[0] || {}) as { connections?: unknown; storage_bytes?: unknown };
      connections = finiteCount(row.connections);
      storageBytes = finiteCount(row.storage_bytes);
    } catch {
      try {
        const storage = await client.query(STORAGE_SQL);
        storageBytes = finiteCount((storage.rows?.[0] as { storage_bytes?: unknown } | undefined)?.storage_bytes);
      } catch {
        storageBytes = null;
      }
      try {
        const activity = await client.query(CONNECTIONS_SQL);
        connections = finiteCount((activity.rows?.[0] as { connections?: unknown } | undefined)?.connections);
      } catch {
        connections = null;
      }
    }
    const queryLatencyMs = Date.now() - started;
    if (connections == null && storageBytes == null) return null;
    return {
      connections,
      storageBytes,
      queryLatencyMs: Number.isFinite(queryLatencyMs) && queryLatencyMs >= 0 ? Math.round(queryLatencyMs) : null,
    };
  } catch {
    return null;
  } finally {
    await client.end().catch(() => undefined);
  }
}
