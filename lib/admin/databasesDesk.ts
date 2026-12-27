/**
 * Staff managed-database operator helpers — inventory mapping only.
 * Never returns password columns, invents PITR/replicas, or claims a live RDS fleet.
 */

import {
  QUERY_RUNNER_ABSENT,
  backendCopy,
  connectionFields,
  defaultEngineVersion,
  engineLabel,
  isUuid,
  observedStatus,
  planTier,
  queryRunnerForInstance,
  recordedHost,
  regionLabel,
  resolveManagedDbPlan,
  sanitizeEngine,
  statusLabel,
  storageGbFromPlan,
  normalizeRegion,
  type DatabaseConnection,
  type DatabaseStatus,
} from '@/lib/managed-db/inventory';

export type AdminManagedDatabase = {
  id: string;
  name: string;
  engine: string;
  engineLabel: string;
  version: string;
  plan: string;
  planId: string;
  storageGb: number;
  maxConnections: number | null;
  status: DatabaseStatus;
  storedStatus: string;
  statusLabel: string;
  hostRecorded: boolean;
  hostLabel: string;
  region: string;
  regionLabel: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  tenantId: string;
  ownerEmail: string;
  externalRef: string | null;
  apiUrl: string | null;
  connection: DatabaseConnection;
  queryRunnerAvailable: boolean;
};

type DatabaseRow = {
  id?: unknown;
  user_id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  engine?: unknown;
  version?: unknown;
  plan?: unknown;
  status?: unknown;
  host?: unknown;
  port?: unknown;
  database_name?: unknown;
  username?: unknown;
  storage_gb?: unknown;
  max_connections?: unknown;
  region?: unknown;
  external_ref?: unknown;
  api_url?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|password_hash|connection_string/i;

/** Explicit staff columns. Password fields stay out of every list and detail payload. */
export const MANAGED_DB_STAFF_SELECT =
  'id, user_id, tenant_id, name, engine, version, plan, status, host, port, database_name, username, storage_gb, max_connections, region, external_ref, api_url, created_at, updated_at';

export const MANAGED_DB_INVENTORY_LIMIT = 200;

export function stripDatabaseSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown; tenant_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function staffManagedDbBackendCopy() {
  const customer = backendCopy();
  return {
    ...customer,
    fleet: false,
    title: 'Managed database inventory',
    detail:
      'Staff inventory lists stored customer databases across accounts. Host, port, and database name appear only after they are recorded. Passwords are never returned by this desk. New rows stay pending host assignment until a host is recorded. This desk does not operate a live RDS or Cloud SQL fleet, publish PITR, or attach replicas. Customer SELECT runs only after a PostgreSQL host and credentials are recorded; otherwise the query action returns 501.',
    queryRunner: QUERY_RUNNER_ABSENT,
  };
}

export function databasesInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No managed databases',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function storedConnectionNote(connection: DatabaseConnection): string {
  if (!connection.published) {
    return 'Connection metadata is pending. Host, port, and username appear only after a host is recorded. Password is not returned by this desk.';
  }
  return `Host recorded. ${connection.passwordHint}`;
}

export function mapAdminDatabase(row: DatabaseRow, ownerEmail: string): AdminManagedDatabase {
  const engine = sanitizeEngine(row.engine) || 'postgres';
  const version = String(row.version || defaultEngineVersion(engine));
  const host = recordedHost(row.host);
  const status = observedStatus(row.status, host);
  const plan = resolveManagedDbPlan(row.plan) || resolveManagedDbPlan('db-starter');
  const storedStatus = String(row.status || 'provisioning');
  const connection = connectionFields({
    engine,
    host: host,
    port: row.port == null ? null : Number(row.port),
    database_name: row.database_name == null ? null : String(row.database_name),
    username: row.username == null ? null : String(row.username),
  });
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    engine,
    engineLabel: engineLabel(engine, version),
    version,
    plan: plan ? planTier(plan) : String(row.plan || 'starter'),
    planId: plan?.id || '',
    storageGb: Number(row.storage_gb || (plan ? storageGbFromPlan(plan) : 10)),
    maxConnections: row.max_connections == null ? null : Number(row.max_connections),
    status,
    storedStatus,
    statusLabel: statusLabel(status, host),
    hostRecorded: Boolean(host),
    hostLabel: host ? 'Host recorded' : 'Pending host assignment',
    region: normalizeRegion(row.region),
    regionLabel: regionLabel(typeof row.region === 'string' ? row.region : null),
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    userId: String(row.user_id || ''),
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
    externalRef: row.external_ref ? String(row.external_ref) : null,
    apiUrl: row.api_url ? String(row.api_url) : null,
    connection,
    queryRunnerAvailable: queryRunnerForInstance({ engine, host }).available,
  };
}

export function databaseMatchesQuery(database: AdminManagedDatabase, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    database.name,
    database.id,
    database.tenantId,
    database.userId,
    database.ownerEmail,
    database.engine,
    database.engineLabel,
    database.plan,
    database.planId,
    database.status,
    database.statusLabel,
    database.hostLabel,
    database.region,
    database.connection.host || '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeManagedDatabases(databases: AdminManagedDatabase[]) {
  return {
    databases: databases.length,
    pendingHost: databases.filter((item) => !item.hostRecorded).length,
    hostRecorded: databases.filter((item) => item.hostRecorded).length,
    errorMarked: databases.filter((item) => item.status === 'error').length,
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
