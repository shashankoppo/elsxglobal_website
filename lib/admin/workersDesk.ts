/**
 * Staff VaultWorkers operator helpers — inventory mapping only.
 * Never invents a live isolate fleet, fake deploys, or dumps full source/secrets.
 */

import {
  backendCopy,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  runtimeStatusLabel,
  utf8Bytes,
  type InventoryStatus,
  type RuntimeProbe,
  type WorkersBackendCopy,
} from '@/lib/workers/inventory';

export type AdminWorker = {
  id: string;
  name: string;
  route: string;
  status: InventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  sourceBytes: number;
  sourceSizeLabel: string;
  sourceHash: string;
  sourcePreview: string | null;
  runtimeStored: string;
  memoryLimitMb: number;
  cpuLimitMs: number;
  replicasStored: string;
  createdAt: string;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  requests24h: null;
  latencyMs: null;
  errorRate: null;
};

export type AdminWorkerLog = {
  id: string;
  timestamp: string;
  level: string;
  method: string;
  path: string;
  statusCode: number | null;
  message: string;
};

export type AdminWorkerDeployment = {
  id: string;
  version: string;
  codeHash: string;
  status: string;
  deployedAt: string;
};

type WorkerRow = {
  id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  route_pattern?: unknown;
  script_code?: unknown;
  runtime?: unknown;
  memory_limit_mb?: unknown;
  cpu_limit_ms?: unknown;
  replicas?: unknown;
  status?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
};

type LogRow = {
  id?: unknown;
  timestamp?: unknown;
  level?: unknown;
  method?: unknown;
  path?: unknown;
  status_code?: unknown;
  message?: unknown;
};

type DeploymentRow = {
  id?: unknown;
  version?: unknown;
  code_hash?: unknown;
  status?: unknown;
  deployed_at?: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|env_var|script_code|source/i;
const PREVIEW_CHARS = 280;

export const WORKERS_INVENTORY_LIMIT = 200;
export const WORKERS_DETAIL_LOG_LIMIT = 50;
export const WORKERS_DETAIL_DEPLOY_LIMIT = 40;

export function stripWorkerSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { tenant_id?: unknown }): string {
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function formatSourceSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb >= 10 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
}

export function sourcePreview(raw: unknown): string {
  const script = String(raw || '');
  if (!script) return '';
  const redacted = script.replace(
    /((?:api[_-]?key|secret|password|token|authorization)\s*[:=]\s*)(['"]?)[^\s'"]+\2/gi,
    '$1$2[redacted]$2',
  );
  if (redacted.length <= PREVIEW_CHARS) return redacted;
  return `${redacted.slice(0, PREVIEW_CHARS)}…`;
}

export function staffWorkersBackendCopy(probe: RuntimeProbe): WorkersBackendCopy {
  const customer = backendCopy(probe);
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      ...customer,
      fleet: false,
      title: 'Loopback workerd adapter answered',
      detail:
        'Staff inventory lists stored customer workers across accounts. A loopback workerd URL is a local adapter, not a live isolate fleet. This desk does not invent worldwide deploys or request traces.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      ...customer,
      fleet: false,
      title: 'Configured workerd adapter answered',
      detail:
        'Inventory belongs to customer accounts. The adapter health check succeeded. That does not prove V8 isolates are deployed worldwide, and this desk does not claim a live fleet.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      ...customer,
      fleet: false,
      title: 'Workerd adapter is configured but not reachable',
      detail:
        'Stored worker rows can still be listed. Runtime stays unconfirmed until the adapter health endpoint answers. A planned route is not a live request handler.',
    };
  }
  return {
    ...customer,
    fleet: false,
    title: 'Isolate runtime is not attached',
    detail:
      'Recorded workers are inventory only. The default localhost workerd address is not treated as a fleet. Until WORKERD_API_URL is set and a real runtime answers, recorded workers will not execute requests.',
  };
}

export function workersInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No workers',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function mapAdminWorker(
  row: WorkerRow,
  probe: RuntimeProbe,
  ownerEmail: string,
  options?: { sourceHash?: string; includePreview?: boolean },
): AdminWorker {
  const status = inventoryStatus(row.status);
  const script = String(row.script_code || '');
  const sourceBytes = utf8Bytes(script);
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    route: String(row.route_pattern || ''),
    status,
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(probe, status),
    sourceBytes,
    sourceSizeLabel: formatSourceSize(sourceBytes),
    sourceHash: options?.sourceHash || '',
    sourcePreview: options?.includePreview ? sourcePreview(script) : null,
    runtimeStored: String(row.runtime || 'v8_isolate'),
    memoryLimitMb: Number(row.memory_limit_mb || 128),
    cpuLimitMs: Number(row.cpu_limit_ms || 50),
    replicasStored: String(row.replicas || ''),
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
    requests24h: null,
    latencyMs: null,
    errorRate: null,
  };
}

export function mapAdminWorkerLog(row: LogRow): AdminWorkerLog {
  return {
    id: String(row.id || ''),
    timestamp: row.timestamp ? String(row.timestamp) : '',
    level: String(row.level || 'info'),
    method: String(row.method || ''),
    path: String(row.path || ''),
    statusCode: row.status_code == null ? null : Number(row.status_code),
    message: String(row.message || ''),
  };
}

export function mapAdminWorkerDeployment(row: DeploymentRow): AdminWorkerDeployment {
  return {
    id: String(row.id || ''),
    version: String(row.version || ''),
    codeHash: String(row.code_hash || ''),
    status: String(row.status || ''),
    deployedAt: row.deployed_at ? String(row.deployed_at) : '',
  };
}

export function workerMatchesQuery(worker: AdminWorker, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    worker.name,
    worker.id,
    worker.tenantId,
    worker.ownerEmail,
    worker.route,
    worker.status,
    worker.sourceSizeLabel,
    worker.sourceHash,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeWorkers(workers: AdminWorker[]) {
  return {
    workers: workers.length,
    recorded: workers.filter((item) => item.status !== 'suspended').length,
    suspended: workers.filter((item) => item.status === 'suspended').length,
    sourceBytes: workers.reduce((sum, item) => sum + item.sourceBytes, 0),
    sourceSizeLabel: formatSourceSize(workers.reduce((sum, item) => sum + item.sourceBytes, 0)),
  };
}

export function staffWorkersDetailCopy(logCount: number, deploymentCount: number) {
  return {
    logs: logsCopy(logCount > 0),
    meters: meterCopy(),
    deployments:
      deploymentCount > 0
        ? {
            collected: true,
            detail: 'These rows are stored deployment records. They are not a live isolate rollout.',
          }
        : {
            collected: false,
            detail: 'No deployment rows are stored for this worker. The desk does not invent deploys.',
          },
  };
}

export function storedReplicasNote(replicas: string): string {
  if (!replicas) return 'No replica label is stored. This desk does not invent a global anycast fleet.';
  return `Stored replica label ${replicas}. That is inventory metadata, not a verified isolate fleet.`;
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
