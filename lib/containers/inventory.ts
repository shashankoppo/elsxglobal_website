import { getActivePlans, getPlan, type PlanDefinition } from '@/lib/platform/plan-registry';

export const MIN_NAMESPACE_NAME = 2;
export const MAX_NAMESPACE_NAME = 63;
export const MIN_WORKLOAD_NAME = 2;
export const MAX_WORKLOAD_NAME = 63;
export const MAX_IMAGE_REF = 255;
export const MAX_WORKLOAD_ROWS = 50;
export const WORKLOAD_TABLE = 'cloud_container_workloads';

export const NAMESPACE_STATUSES = ['provisioning', 'active', 'suspended', 'deleted'] as const;
export type NamespaceInventoryStatus = (typeof NAMESPACE_STATUSES)[number];

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._\-/:@]{0,254}$/;

export const ORCHESTRATOR_ABSENT = {
  configured: false,
  reachable: false,
  loopback: false,
  fleet: false,
  title: 'Container orchestrator is not attached',
  detail:
    'Namespace and workload names are stored for this signed-in account. There is no live k3s, ECS, GKE, or Cloud Run fleet on this desk. Replica counts, pod logs, CPU, and memory are not published. Scale, restart, and log tail stay unavailable.',
} as const;

export type OrchestratorProbe = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
};

export type ContainerCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

export type WorkloadRow = {
  id: string;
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

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeDnsLabel(raw: unknown, min: number, max: number): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < min || name.length > max) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeNamespaceName(raw: unknown): string | null {
  return sanitizeDnsLabel(raw, MIN_NAMESPACE_NAME, MAX_NAMESPACE_NAME);
}

export function sanitizeWorkloadName(raw: unknown): string | null {
  return sanitizeDnsLabel(raw, MIN_WORKLOAD_NAME, MAX_WORKLOAD_NAME);
}

export function sanitizeDisplayName(raw: unknown): string | null {
  const label = String(raw || '').trim();
  if (label.length < 2 || label.length > 80) return null;
  if (/[\0\r\n]/.test(label)) return null;
  return label;
}

export function sanitizeImageRef(raw: unknown): string | null {
  const image = String(raw || '').trim();
  if (!image || image.length > MAX_IMAGE_REF) return null;
  if (image.includes('..') || image.includes(' ') || image.includes('\\')) return null;
  if (!IMAGE_RE.test(image)) return null;
  return image;
}

export function sanitizeRequestedReplicas(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const replicas = Math.floor(value);
  if (replicas < 1 || replicas > 20) return null;
  return replicas;
}

export function sanitizeContainerPort(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const port = Math.floor(value);
  if (port < 1 || port > 65535) return null;
  return port;
}

export function resolveContainersPlan(raw: unknown): PlanDefinition | null {
  const value = String(raw || '').trim().toLowerCase();
  if (!value || value === 'starter') return getPlan('containers-starter') || null;
  if (value === 'pro') return getPlan('containers-pro') || null;
  const plan = getPlan(value);
  if (!plan || plan.category !== 'containers' || plan.is_active === false) return null;
  return plan;
}

export function planTier(plan: PlanDefinition): 'starter' | 'pro' {
  return plan.tier === 'pro' ? 'pro' : 'starter';
}

export function catalogPlans(): ContainerCatalogPlan[] {
  return getActivePlans('containers').map((plan: PlanDefinition) => ({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    monthlyPaise: plan.price_monthly_paise,
    features: plan.features.filter((feature) => !/k3s|kubectl|ingress|load balancer|kubernetes/i.test(feature)),
  }));
}

export function inventoryStatus(raw: unknown): NamespaceInventoryStatus {
  const value = String(raw || 'provisioning').toLowerCase();
  if (value === 'active') return 'active';
  if (value === 'suspended') return 'suspended';
  if (value === 'deleted') return 'deleted';
  return 'provisioning';
}

export function inventoryStatusLabel(status: NamespaceInventoryStatus): string {
  if (status === 'suspended') return 'Suspended in inventory';
  if (status === 'deleted') return 'Deleted';
  if (status === 'active') return 'Inventory recorded';
  return 'Pending orchestrator';
}

export function runtimeStatusLabel(probe: OrchestratorProbe): string {
  if (!probe.configured) return 'Orchestrator not attached';
  if (!probe.reachable) return 'Configured orchestrator did not answer';
  if (probe.loopback) return 'Loopback adapter answered';
  return 'Adapter answered; fleet not verified';
}

export function k3sBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const raw = String(env.K3S_API_URL || '').trim().replace(/\/+$/, '');
  return raw || null;
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

export function isLoopbackOrchestratorUrl(url: string): boolean {
  try {
    return isLoopbackHost(new URL(url).hostname);
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(url);
  }
}

export function backendCopy(probe: OrchestratorProbe) {
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Loopback orchestrator adapter answered',
      detail:
        'Namespace inventory belongs to this signed-in account. A loopback k3s URL is a local adapter, not a live cluster fleet. Replica counts, logs, CPU, and memory are not published here.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Configured orchestrator adapter answered',
      detail:
        'Namespace inventory belongs to this signed-in account. The adapter health check succeeded. That does not prove pods are scheduled, and this desk does not claim ECS, GKE, or Cloud Run parity.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      ...probe,
      fleet: false as const,
      title: 'Orchestrator is configured but not reachable',
      detail:
        'Inventory can still be recorded. Runtime stays unconfirmed until the orchestrator health endpoint answers. Recorded namespaces are not running workloads.',
    };
  }
  return {
    ...ORCHESTRATOR_ABSENT,
    title: 'Namespace inventory',
    detail: ORCHESTRATOR_ABSENT.detail,
  };
}

export function workloadsCopy(available: boolean, rowCount: number) {
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Recorded workload inventory',
      detail:
        'These rows are names and image refs stored for this account. They are not proof of scheduled pods, observed replicas, or a live log stream.',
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
    title: 'Workload table is not reachable',
    detail:
      'Workload inventory could not be read. The desk does not invent deployments, replica counts, or container logs.',
  };
}

export function logsCopy() {
  return {
    collected: false,
    title: 'No live log stream',
    detail: 'Container logs are not collected on this control plane. The desk does not invent stdout lines.',
  };
}

export function meterCopy() {
  return {
    cpuUsed: null as number | null,
    memUsed: null as number | null,
    pods: null as number | null,
    observedReplicas: null as number | null,
    detail: 'CPU, memory, pod counts, and observed replicas are not metered on this desk.',
  };
}

export async function probeOrchestrator(
  env: Record<string, string | undefined> = process.env,
): Promise<OrchestratorProbe> {
  const base = k3sBaseUrl(env);
  if (!base) {
    try {
      const { computeAgentConfigured, probeComputeAgent } = await import('@/lib/infra/computeAgent');
      if (computeAgentConfigured()) {
        const health = await probeComputeAgent();
        return { configured: true, reachable: health.ok && health.docker, loopback: false };
      }
    } catch {
      /* k3s remains preferred when configured */
    }
    return { configured: false, reachable: false, loopback: false };
  }
  const loopback = isLoopbackOrchestratorUrl(base);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${base}/readyz`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return { configured: true, reachable: res.ok, loopback };
  } catch {
    return { configured: true, reachable: false, loopback };
  } finally {
    clearTimeout(timer);
  }
}
