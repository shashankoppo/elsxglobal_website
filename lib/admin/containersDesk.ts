/**
 * Staff VaultContainers operator helpers — inventory mapping only.
 * Never returns kubeconfigs, tokens, registry passwords, or invents a live k3s fleet.
 */

import {
  MAX_WORKLOAD_ROWS,
  WORKLOAD_TABLE,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  logsCopy,
  meterCopy,
  planTier,
  resolveContainersPlan,
  runtimeStatusLabel,
  workloadsCopy,
  type NamespaceInventoryStatus,
  type OrchestratorProbe,
} from '@/lib/containers/inventory';

export type AdminContainerNamespace = {
  id: string;
  name: string;
  displayName: string;
  namespace: string;
  plan: string;
  planId: string;
  imageSummary: string;
  workloadCount: number | null;
  inventoryStatus: NamespaceInventoryStatus;
  storedStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  storedNodeQuota: number | null;
  storedCpuQuota: string | null;
  storedMemoryQuota: string | null;
  cluster: null;
  region: null;
  cpuUsed: null;
  memUsed: null;
  pods: null;
  createdAt: string;
  userId: string;
  tenantId: string;
  ownerEmail: string;
};

export type AdminContainerWorkload = {
  id: string;
  namespaceId: string;
  name: string;
  image: string;
  requestedReplicas: number | null;
  containerPort: number | null;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  createdAt: string;
  observedReplicas: null;
  availableReplicas: null;
};

type NamespaceRow = {
  id?: unknown;
  user_id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  namespace?: unknown;
  display_name?: unknown;
  plan?: unknown;
  status?: unknown;
  node_count?: unknown;
  cpu_limit?: unknown;
  memory_limit?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

type WorkloadRow = {
  id?: unknown;
  namespace_id?: unknown;
  name?: unknown;
  image?: unknown;
  requested_replicas?: unknown;
  container_port?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS =
  /secret|password|token|credential|access_key|api_key|kubeconfig|kube_config|registry_pass|bearer|k3s_token|dockerconfig/i;

/** Explicit staff columns. Kubeconfigs, tokens, and registry passwords stay out. */
export const CONTAINER_STAFF_SELECT =
  'id, user_id, tenant_id, name, namespace, display_name, plan, status, node_count, cpu_limit, memory_limit, created_at';

export const CONTAINER_WORKLOAD_STAFF_SELECT =
  'id, namespace_id, user_id, name, image, requested_replicas, container_port, status, created_at';

export const CONTAINERS_INVENTORY_LIMIT = 200;
export const CONTAINERS_WORKLOAD_SCAN_LIMIT = 2000;
export { MAX_WORKLOAD_ROWS, WORKLOAD_TABLE };

export function stripContainerSecrets<T extends Record<string, unknown>>(row: T): T {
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

/** Drop registry userinfo so staff lists never show pull passwords. */
export function staffImageRef(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  const withPassword = value.match(/^([^/@\s:]+):([^/@\s]+)@(.+)$/);
  if (withPassword) return withPassword[3];
  const withUser = value.match(/^([^/@\s]+)@([^/\s]+\/.+)$/);
  if (withUser) return withUser[2];
  return value.replace(/\/\/[^/@\s]+@/, '//');
}

function asPositiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function asStoredQuota(value: unknown): string | null {
  const text = String(value || '').trim();
  return text || null;
}

export function staffContainersBackendCopy(probe: OrchestratorProbe) {
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Loopback orchestrator adapter answered',
      detail:
        'Staff inventory lists stored customer namespaces across accounts. A loopback k3s URL is a local adapter, not a live cluster fleet. Replica counts, pod logs, CPU, and memory are not published.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Configured orchestrator adapter answered',
      detail:
        'Inventory belongs to customer accounts. The adapter health check succeeded. That does not prove pods are scheduled, and this desk does not claim ECS, GKE, or Cloud Run parity.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Orchestrator is configured but not reachable',
      detail:
        'Stored namespace rows can still be listed. Runtime stays unconfirmed until the orchestrator health endpoint answers. Recorded namespaces are not running workloads.',
    };
  }
  return {
    configured: false,
    reachable: false,
    loopback: false,
    fleet: false as const,
    title: 'Container orchestrator is not attached',
    detail:
      'Recorded namespaces are inventory only. The probe does not run until K3S_API_URL is set. This desk does not invent a k3s fleet, live pods, or container logs.',
  };
}

export function containersInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No container namespaces',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function staffWorkloadsCopy(available: boolean, rowCount: number) {
  const customer = workloadsCopy(available, rowCount);
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Recorded workload inventory',
      detail:
        'These rows are names and image refs stored for this customer namespace. They are not proof of scheduled pods, observed replicas, or a live log stream.',
    };
  }
  if (available) {
    return {
      available: true,
      title: 'No workloads recorded',
      detail:
        'This namespace has no stored workload rows. Empty is not a live replica count of zero, because no orchestrator inventory is collected here.',
    };
  }
  return {
    available: false,
    title: customer.title,
    detail:
      'Workload inventory could not be read. The desk does not invent deployments, replica counts, or container logs.',
  };
}

export function staffQuotaNote(namespace: Pick<AdminContainerNamespace, 'storedNodeQuota' | 'storedCpuQuota' | 'storedMemoryQuota'>): string {
  const parts = [
    namespace.storedNodeQuota != null ? `nodes ${namespace.storedNodeQuota}` : null,
    namespace.storedCpuQuota ? `CPU ${namespace.storedCpuQuota}` : null,
    namespace.storedMemoryQuota ? `memory ${namespace.storedMemoryQuota}` : null,
  ].filter(Boolean);
  if (!parts.length) {
    return 'No catalog quota is stored. CPU, memory, and pod counts are not metered on this desk.';
  }
  return `Stored catalog quota (${parts.join(', ')}). These values are inventory labels, not live usage.`;
}

export function mapAdminNamespace(
  row: NamespaceRow,
  probe: OrchestratorProbe,
  ownerEmail: string,
  images: string[] = [],
  workloadCount: number | null = null,
): AdminContainerNamespace {
  const plan = resolveContainersPlan(row.plan);
  const status = inventoryStatus(row.status);
  const slug = String(row.namespace || row.name || '');
  const storedImages = images.map((image) => staffImageRef(image)).filter(Boolean);
  return {
    id: String(row.id || ''),
    name: String(row.name || slug),
    displayName: String(row.display_name || slug),
    namespace: slug,
    plan: plan ? planTier(plan) : String(row.plan || 'starter'),
    planId: plan?.id || 'containers-starter',
    imageSummary: storedImages.slice(0, 3).join(', '),
    workloadCount,
    inventoryStatus: status,
    storedStatus: String(row.status || ''),
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(probe),
    storedNodeQuota: asPositiveInt(row.node_count),
    storedCpuQuota: asStoredQuota(row.cpu_limit),
    storedMemoryQuota: asStoredQuota(row.memory_limit),
    cluster: null,
    region: null,
    cpuUsed: null,
    memUsed: null,
    pods: null,
    createdAt: row.created_at ? String(row.created_at) : '',
    userId: String(row.user_id || ''),
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
  };
}

export function mapAdminWorkload(row: WorkloadRow, probe: OrchestratorProbe): AdminContainerWorkload {
  const replicas = Number(row.requested_replicas);
  const port = Number(row.container_port);
  return {
    id: String(row.id || ''),
    namespaceId: String(row.namespace_id || ''),
    name: String(row.name || ''),
    image: staffImageRef(row.image),
    requestedReplicas: Number.isFinite(replicas) && replicas > 0 ? replicas : null,
    containerPort: Number.isFinite(port) && port > 0 ? port : null,
    inventoryStatusLabel: 'Inventory recorded',
    runtimeStatusLabel: runtimeStatusLabel(probe),
    createdAt: row.created_at ? String(row.created_at) : '',
    observedReplicas: null,
    availableReplicas: null,
  };
}

export function namespaceMatchesQuery(namespace: AdminContainerNamespace, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    namespace.name,
    namespace.displayName,
    namespace.namespace,
    namespace.id,
    namespace.tenantId,
    namespace.userId,
    namespace.ownerEmail,
    namespace.plan,
    namespace.planId,
    namespace.imageSummary,
    namespace.inventoryStatus,
    namespace.storedStatus,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeNamespaces(namespaces: AdminContainerNamespace[]) {
  return {
    namespaces: namespaces.length,
    recorded: namespaces.filter((item) => item.inventoryStatus === 'active').length,
    pending: namespaces.filter((item) => item.inventoryStatus === 'provisioning').length,
    suspended: namespaces.filter((item) => item.inventoryStatus === 'suspended').length,
  };
}

export function groupImagesByNamespace(
  rows: Array<{ namespace_id?: unknown; image?: unknown }>,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const id = String(row.namespace_id || '');
    if (!id) continue;
    const list = map.get(id) || [];
    const image = staffImageRef(row.image);
    if (image && !list.includes(image)) list.push(image);
    map.set(id, list);
  }
  return map;
}

export function countWorkloadsByNamespace(
  rows: Array<{ namespace_id?: unknown }>,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const id = String(row.namespace_id || '');
    if (!id) continue;
    map.set(id, (map.get(id) || 0) + 1);
  }
  return map;
}

export function staffContainersDetailCopy(workloadAvailable: boolean, workloadCount: number) {
  return {
    workloads: staffWorkloadsCopy(workloadAvailable, workloadCount),
    logs: logsCopy(),
    meters: meterCopy(),
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function staffSafeContainerRow(row: Record<string, unknown>): Record<string, unknown> {
  return stripContainerSecrets(row);
}
