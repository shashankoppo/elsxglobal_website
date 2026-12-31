import { CONTACT } from '@/lib/contact';

export const MIN_WORKER_NAME = 2;
export const MAX_WORKER_NAME = 63;
export const MAX_ROUTE_PATTERN = 240;
export const MAX_SCRIPT_BYTES = 256 * 1024;
export const MAX_LOG_LINES = 50;
export const WORKERS_PORTAL_PATH = '/portal/cloud/workers';
export const WORKERS_DOCS_PATH = '/vaulthost/workers';

export const INVENTORY_STATUSES = ['running', 'throttled', 'suspended'] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROUTE_RE = /^[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%*-]+$/;

export const DEFAULT_WORKER_SCRIPT = `export default {
  async fetch() {
    return new Response('ok');
  },
};
`;

export type WorkersBackendCopy = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
  fleet: false;
  title: string;
  detail: string;
};

export type RuntimeProbe = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeWorkerName(raw: string): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_WORKER_NAME || name.length > MAX_WORKER_NAME) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeRoutePattern(raw: unknown, fallbackName: string): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return `/${fallbackName}/*`;
  }
  const route = String(raw).trim();
  if (!route || route.length > MAX_ROUTE_PATTERN) return null;
  if (/[\0\r\n\t ]/.test(route)) return null;
  if (route.includes('..')) return null;
  if (!ROUTE_RE.test(route)) return null;
  return route;
}

export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function sanitizeScript(raw: unknown): string | null {
  if (raw === undefined || raw === null) return DEFAULT_WORKER_SCRIPT;
  if (typeof raw !== 'string') return null;
  if (raw.includes('\0')) return null;
  if (utf8Bytes(raw) > MAX_SCRIPT_BYTES) return null;
  return raw;
}

export function inventoryStatus(raw: unknown): InventoryStatus {
  const value = String(raw || 'running').trim().toLowerCase();
  if (value === 'suspended' || value === 'throttled') return value;
  return 'running';
}

export function inventoryStatusLabel(status: InventoryStatus): string {
  if (status === 'suspended') return 'Suspended in inventory';
  if (status === 'throttled') return 'Throttled in inventory';
  return 'Recorded in inventory';
}

export function runtimeStatusLabel(probe: RuntimeProbe, inventory: InventoryStatus): string {
  if (inventory === 'suspended') return 'Runtime suspend pending';
  if (!probe.configured) return 'Runtime unavailable';
  if (!probe.reachable) return 'Configured runtime did not answer';
  if (probe.loopback) return 'Loopback adapter answered';
  return 'Adapter answered; fleet not verified';
}

export function normalizeWorkerdUrl(raw: unknown): string | null {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return value;
  } catch {
    return null;
  }
}

export function workerdBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  return normalizeWorkerdUrl(env.WORKERD_API_URL);
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

export function isLoopbackRuntimeUrl(url: string): boolean {
  try {
    return isLoopbackHost(new URL(url).hostname);
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(url);
  }
}

export function backendCopy(probe: RuntimeProbe): WorkersBackendCopy {
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      configured: true,
      reachable: true,
      loopback: true,
      fleet: false,
      title: 'Loopback workerd adapter answered',
      detail:
        'Worker names, routes, and source are stored for this signed-in account. A loopback workerd URL is a local adapter, not a live global isolate fleet. When the adapter accepts an invoke, /w/<name>/ is dispatched there. If it does not execute the request, /w falls back in-process and that fallback is not workerd. Request counts are not metered here, and saving a script is not a worldwide deploy.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      configured: true,
      reachable: true,
      loopback: false,
      fleet: false,
      title: 'Configured workerd adapter answered',
      detail:
        'Worker inventory belongs to this signed-in account. The adapter health check succeeded. When the adapter accepts an invoke, /w/<name>/ is dispatched there. That does not prove V8 isolates are deployed worldwide, and this desk does not claim Cloudflare Workers parity or a sub-30-second global rollout. If the adapter does not execute the request, /w falls back in-process.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      configured: true,
      reachable: false,
      loopback: probe.loopback,
      fleet: false,
      title: 'Workerd adapter is configured but not reachable',
      detail:
        'Inventory can still be created and source can be saved. The configured adapter did not answer, so workerd did not run. Requests to /w/<name>/ fall back to in-process execution on this deployment.',
    };
  }
  return {
    configured: false,
    reachable: false,
    loopback: false,
    fleet: false,
    title: 'Isolate runtime is not attached',
    detail:
      'Creating a worker stores inventory and source for this account. Requests to /w/<name>/ execute in-process on this deployment when no workerd adapter is configured. The default localhost workerd address is not treated as a fleet.',
  };
}

export function invokeHonestyCopy(runtime: 'workerd-adapter' | 'in-process-vm', reason: string): string {
  if (reason) return reason;
  if (runtime === 'workerd-adapter') {
    return 'This /w request was dispatched to the configured workerd adapter. That adapter is not a Cloudflare fleet.';
  }
  return 'This /w request ran in-process on this deployment. workerd did not run.';
}

export function meterCopy(input?: {
  requests24h?: number | null;
  latencyMs?: number | null;
  errorRate?: number | null;
}) {
  const requests24h = input?.requests24h ?? null;
  const latencyMs = input?.latencyMs ?? null;
  const errorRate = input?.errorRate ?? null;
  return {
    requests24h,
    latencyMs,
    errorRate,
    detail:
      requests24h == null
        ? 'Request volume, latency, and error rate are not collected on this control plane. A deploy or inventory write is not a request meter.'
        : 'Counts come from stored /w/ invocation logs on this control plane. They are not a worldwide isolate meter.',
  };
}

export function logsCopy(collected: boolean) {
  if (collected) {
    return {
      collected: true,
      detail: 'These rows came from stored worker logs for this account. They are not a live worldwide tail.',
    };
  }
  return {
    collected: false,
    detail: 'No execution logs are stored for this worker. The desk does not invent request traces.',
  };
}

export function supportLine() {
  return `Desk: ${CONTACT.website.main}${WORKERS_PORTAL_PATH}. Help: ${CONTACT.email.support}.`;
}

export async function probeWorkerdAt(base: string): Promise<RuntimeProbe> {
  const loopback = isLoopbackRuntimeUrl(base);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${base}/health`, {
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

export async function probeWorkerd(env: Record<string, string | undefined> = process.env): Promise<RuntimeProbe> {
  const base = workerdBaseUrl(env);
  if (!base) return { configured: false, reachable: false, loopback: false };
  return probeWorkerdAt(base);
}
