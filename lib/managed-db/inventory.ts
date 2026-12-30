import { getActivePlans, getPlan, type PlanDefinition } from '@/lib/platform/plan-registry';

export const MIN_DATABASE_NAME = 2;
export const MAX_DATABASE_NAME = 63;

export const DATABASE_ENGINES = ['postgres', 'mysql'] as const;
export type DatabaseEngine = (typeof DATABASE_ENGINES)[number];

export const DATABASE_STATUSES = ['provisioning', 'active', 'stopped', 'error', 'deleted'] as const;
export type DatabaseStatus = (typeof DATABASE_STATUSES)[number];

export const DATABASE_REGIONS = [
  { id: 'ap-south-1', label: 'Mumbai (inventory label)' },
  { id: 'ap-south-2', label: 'Hyderabad (inventory label)' },
  { id: 'eu-central-1', label: 'Frankfurt (inventory label)' },
] as const;

export type DatabaseRegionId = (typeof DATABASE_REGIONS)[number]['id'];

export const QUERY_RUNNER_ABSENT = {
  available: false,
  title: 'Query runner is not attached',
  detail:
    'SQL from this desk is not executed until a PostgreSQL host and credentials are recorded. Missing host or credentials returns 501. There is no live RDS, Cloud SQL, replica console, or backup browser on this server.',
} as const;

export const QUERY_RUNNER_SELECT = {
  available: true,
  title: 'Read-only SELECT',
  detail:
    'This instance has a recorded host. The desk runs SELECT only after credentials are stored. Mutations, backups, replicas, and MySQL queries still return 501 or fail closed.',
} as const;

export function queryRunnerForInstance(row: {
  engine?: string | null;
  host?: string | null;
  username?: string | null;
  database_name?: string | null;
  credentialsRecorded?: boolean;
}): typeof QUERY_RUNNER_ABSENT | typeof QUERY_RUNNER_SELECT {
  const host = recordedHost(row.host);
  const engine = sanitizeEngine(row.engine) || 'postgres';
  if (!host || engine !== 'postgres') return QUERY_RUNNER_ABSENT;
  if (row.credentialsRecorded === false) return QUERY_RUNNER_ABSENT;
  if (row.credentialsRecorded === true) return QUERY_RUNNER_SELECT;
  if (String(row.username || '').trim() && String(row.database_name || '').trim()) return QUERY_RUNNER_SELECT;
  return QUERY_RUNNER_ABSENT;
}

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HOST_RE = /^[a-zA-Z0-9._:-]+$/;
const ALLOWED_REGIONS = new Set<string>(DATABASE_REGIONS.map((region) => region.id));

export type ManagedDbCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  storageGb: number;
  monthlyPaise: number;
  engines: DatabaseEngine[];
  features: string[];
};

export type DatabaseConnection = {
  published: boolean;
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  passwordPublished: false;
  passwordHint: string;
  connectionString: string | null;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeDatabaseName(raw: unknown): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_DATABASE_NAME || name.length > MAX_DATABASE_NAME) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeEngine(raw: unknown): DatabaseEngine | null {
  const value = String(raw || 'postgres').trim().toLowerCase();
  if (value === 'postgresql' || value === 'pg') return 'postgres';
  return (DATABASE_ENGINES as readonly string[]).includes(value) ? (value as DatabaseEngine) : null;
}

export function defaultEngineVersion(engine: DatabaseEngine): string {
  return engine === 'mysql' ? '8' : '17';
}

export function defaultPort(engine: string | null | undefined): number {
  return String(engine || '').toLowerCase() === 'mysql' ? 3306 : 5432;
}

export function normalizeRegion(raw: unknown): DatabaseRegionId {
  const value = String(raw || '').trim().toLowerCase();
  if (ALLOWED_REGIONS.has(value)) return value as DatabaseRegionId;
  if (value.includes('hyderabad')) return 'ap-south-2';
  if (value.includes('frankfurt') || value.includes('eu-central') || value.includes('eu_central')) {
    return 'eu-central-1';
  }
  return 'ap-south-1';
}

export function regionLabel(id?: string | null): string {
  const normalized = normalizeRegion(id);
  return DATABASE_REGIONS.find((region) => region.id === normalized)?.label || 'Unspecified region';
}

export function resolveManagedDbPlan(raw: unknown): PlanDefinition | null {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return getPlan('db-starter') || null;
  if (value === 'starter' || value === 'free') return getPlan('db-starter') || null;
  if (value === 'pro' || value === 'team') return getPlan('db-pro') || null;
  if (value === 'enterprise') return getPlan('db-enterprise') || null;
  const plan = getPlan(value);
  if (!plan || plan.category !== 'managed_db' || plan.is_active === false) return null;
  return plan;
}

export function planTier(plan: PlanDefinition): 'starter' | 'pro' | 'enterprise' {
  if (plan.tier === 'enterprise') return 'enterprise';
  if (plan.tier === 'pro') return 'pro';
  return 'starter';
}

export function storageGbFromPlan(plan: PlanDefinition): number {
  for (const feature of plan.features) {
    const match = String(feature).match(/(\d+)\s*GB(?:\s+(?:NVMe|SSD|storage))?/i);
    if (match && /NVMe|SSD|storage/i.test(feature)) return Number(match[1]);
  }
  return 10;
}

export function catalogPlans(): ManagedDbCatalogPlan[] {
  return getActivePlans('managed_db').map((plan) => ({
    id: plan.id,
    name: plan.name,
    tier: planTier(plan),
    storageGb: storageGbFromPlan(plan),
    monthlyPaise: plan.price_monthly_paise,
    engines: [...DATABASE_ENGINES],
    features: plan.features.filter((feature) => !/backup|replica|failover|pitr|point-in-time/i.test(feature)),
  }));
}

export function recordedHost(raw: unknown): string | null {
  const host = String(raw || '').trim();
  if (!host) return null;
  if (host.includes('://') || host.includes('@') || host.includes('/') || /\s/.test(host)) return null;
  if (!HOST_RE.test(host) && host !== '::1') return null;
  return host;
}

export function observedStatus(stored: unknown, host: string | null): DatabaseStatus {
  const value = String(stored || 'provisioning').toLowerCase();
  if (value === 'deleted') return 'deleted';
  if (value === 'error') return 'error';
  if (value === 'stopped') return 'stopped';
  if (host && value === 'active') return 'active';
  if (host && value === 'provisioning') return 'provisioning';
  return 'provisioning';
}

export function statusLabel(status: DatabaseStatus, host: string | null): string {
  if (status === 'active' && host) return 'Host recorded';
  if (status === 'stopped') return 'Stopped';
  if (status === 'error') return 'Error';
  if (status === 'deleted') return 'Deleted';
  return host ? 'Provisioning' : 'Pending host assignment';
}

export function connectionFields(row: {
  engine?: string | null;
  host?: string | null;
  port?: number | null;
  database_name?: string | null;
  username?: string | null;
}): DatabaseConnection {
  const host = recordedHost(row.host);
  const passwordHint = 'Password is not returned by this desk.';
  if (!host) {
    return {
      published: false,
      host: null,
      port: null,
      databaseName: row.database_name ? String(row.database_name) : null,
      username: row.username ? String(row.username) : null,
      passwordPublished: false,
      passwordHint,
      connectionString: null,
    };
  }

  const engine = String(row.engine || 'postgres');
  const port = Number(row.port) > 0 ? Number(row.port) : defaultPort(engine);
  const databaseName = row.database_name ? String(row.database_name) : null;
  const username = row.username ? String(row.username) : null;
  const scheme = engine === 'mysql' ? 'mysql' : 'postgresql';
  const auth = username ? `${encodeURIComponent(username)}@` : '';
  const path = databaseName ? `/${encodeURIComponent(databaseName)}` : '';
  return {
    published: true,
    host,
    port,
    databaseName,
    username,
    passwordPublished: false,
    passwordHint,
    connectionString: `${scheme}://${auth}${host}:${port}${path}`,
  };
}

export const DATABASE_PROVIDER_ABSENT = {
  connected: false,
  provider: 'Managed SQL provider',
  detail:
    'No live RDS or Cloud SQL adapter is attached. Request rows stay in this deployment inventory. Create and list still run. CPU and IOPS stay unpublished. Connections, storage used, and query latency publish only after a live PostgreSQL probe on a recorded host.',
} as const;

export const UNPUBLISHED_DATABASE_METERS = [
  { id: 'cpu', label: 'CPU' },
  { id: 'connections', label: 'Connections' },
  { id: 'storageUsed', label: 'Storage used' },
  { id: 'queryLatency', label: 'Query latency' },
  { id: 'iops', label: 'IOPS' },
] as const;

export type DatabaseMeterId = (typeof UNPUBLISHED_DATABASE_METERS)[number]['id'];

export type DatabaseMeterValues = Record<DatabaseMeterId, string | number | null>;

export type LiveDatabaseProbe = {
  connections: number | null;
  storageBytes: number | null;
  queryLatencyMs: number | null;
};

export function unpublishedDatabaseMeters(): DatabaseMeterValues {
  return {
    cpu: null,
    connections: null,
    storageUsed: null,
    queryLatency: null,
    iops: null,
  };
}

export function formatStorageUsed(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${Math.trunc(bytes)} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function metersFromLiveProbe(probe: LiveDatabaseProbe): DatabaseMeterValues {
  const connections = probe.connections == null ? null : Number(probe.connections);
  const storageBytes = probe.storageBytes == null ? null : Number(probe.storageBytes);
  const queryLatencyMs = probe.queryLatencyMs == null ? null : Number(probe.queryLatencyMs);
  const storageUsed =
    storageBytes != null && Number.isFinite(storageBytes) && storageBytes >= 0 ? formatStorageUsed(storageBytes) : null;
  return {
    cpu: null,
    connections: connections != null && Number.isFinite(connections) && connections >= 0 ? Math.trunc(connections) : null,
    storageUsed,
    queryLatency:
      queryLatencyMs != null && Number.isFinite(queryLatencyMs) && queryLatencyMs >= 0 ? `${Math.round(queryLatencyMs)} ms` : null,
    iops: null,
  };
}

export function aggregateDatabaseMeters(
  probes: Array<LiveDatabaseProbe | null>,
  eligibleCount: number,
): DatabaseMeterValues {
  if (eligibleCount <= 0) return unpublishedDatabaseMeters();
  const live = probes.filter((probe): probe is LiveDatabaseProbe => probe != null);
  if (live.length === 0 || live.length !== eligibleCount) return unpublishedDatabaseMeters();
  const connectionsReady = live.every((probe) => probe.connections != null && Number.isFinite(probe.connections) && probe.connections >= 0);
  const storageReady = live.every((probe) => probe.storageBytes != null && Number.isFinite(probe.storageBytes) && probe.storageBytes >= 0);
  const latencyReady = live.every((probe) => probe.queryLatencyMs != null && Number.isFinite(probe.queryLatencyMs) && probe.queryLatencyMs >= 0);
  return metersFromLiveProbe({
    connections: connectionsReady ? live.reduce((sum, probe) => sum + Number(probe.connections), 0) : null,
    storageBytes: storageReady ? live.reduce((sum, probe) => sum + Number(probe.storageBytes), 0) : null,
    queryLatencyMs: latencyReady ? live.reduce((max, probe) => Math.max(max, Number(probe.queryLatencyMs)), 0) : null,
  });
}

export function backendCopy(meters: DatabaseMeterValues = unpublishedDatabaseMeters(), liveProbe = false) {
  return {
    configured: false,
    queryRunner: QUERY_RUNNER_ABSENT,
    title: 'Managed database inventory',
    detail: liveProbe
      ? 'Create requests are stored for this signed-in account. Connections and storage used come from a live PostgreSQL probe on a recorded host. Query latency is that probe SELECT round trip. CPU and IOPS stay unpublished. This desk does not operate a live RDS or Cloud SQL fleet, publish backups, or attach replicas.'
      : 'Create requests are stored for this signed-in account. Host, port, and database name appear only after they are recorded. Connections, storage used, and query latency stay unpublished until a PostgreSQL host and credentials answer a probe. CPU and IOPS stay unpublished. This desk does not operate a live RDS or Cloud SQL fleet, publish backups, or attach replicas.',
    adapter: DATABASE_PROVIDER_ABSENT,
    meters,
  };
}

export function engineLabel(engine: string | null | undefined, version?: string | null): string {
  const safe = sanitizeEngine(engine) || 'postgres';
  const ver = String(version || defaultEngineVersion(safe));
  return safe === 'mysql' ? `MySQL ${ver}` : `PostgreSQL ${ver}`;
}
