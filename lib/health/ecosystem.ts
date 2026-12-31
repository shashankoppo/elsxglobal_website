import type { ProbeResult, ProbeStatus } from '@/lib/health/status';
import { sanitizePublicDetail } from '@/lib/health/public';

export type EcosystemProbe = ProbeResult & { group: string };

type RouteProbe = {
  id: string;
  name: string;
  group: string;
  path: string;
  alive: number[];
};

const AUTH_GATED = [401, 403];
const PUBLIC_OK = [200, 204, 301, 302, 307, 308];
const PROBE_CONCURRENCY = 4;
const PROBE_TIMEOUT_MS = 12_000;

const ROUTE_PROBES: RouteProbe[] = [
  { id: 'portal', name: 'Portal sign-in', group: 'basics', path: '/portal/login', alive: PUBLIC_OK },
  { id: 'admin', name: 'Admin panel', group: 'basics', path: '/admin/login', alive: PUBLIC_OK },
  { id: 'checkout', name: 'Checkout', group: 'basics', path: '/vaulthost/checkout/', alive: PUBLIC_OK },
  { id: 'compare', name: 'Plan compare', group: 'basics', path: '/vaulthost/compare/', alive: PUBLIC_OK },
  { id: 'pricing', name: 'Plan pricing', group: 'basics', path: '/vaulthost/pricing/', alive: PUBLIC_OK },
  { id: 'addons-page', name: 'Add-ons catalog page', group: 'basics', path: '/vaulthost/addons/', alive: PUBLIC_OK },
  { id: 'gateway', name: 'Gateway desk API', group: 'desks', path: '/api/portal/zt-network-desk?kind=gateway', alive: AUTH_GATED },
  { id: 'casb', name: 'CASB desk API', group: 'desks', path: '/api/portal/zt-network-desk?kind=casb', alive: AUTH_GATED },
  { id: 'dlp', name: 'DLP desk API', group: 'desks', path: '/api/portal/zt-network-desk?kind=dlp', alive: AUTH_GATED },
  { id: 'browser-isolation', name: 'Browser isolation desk API', group: 'desks', path: '/api/portal/zt-network-desk?kind=browser-isolation', alive: AUTH_GATED },
  { id: 'workers', name: 'Workers desk API', group: 'desks', path: '/api/cloud/workers', alive: AUTH_GATED },
  { id: 'durable-objects', name: 'Durable objects runtime', group: 'desks', path: '/api/portal/compute-runtime?kind=durable-objects', alive: AUTH_GATED },
  { id: 'workflows', name: 'Workflows runtime', group: 'desks', path: '/api/portal/compute-runtime?kind=workflows', alive: AUTH_GATED },
  { id: 'ai', name: 'AI gateway desk API', group: 'desks', path: '/api/cloud/ai-gateway', alive: AUTH_GATED },
  { id: 'images', name: 'Images runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=images', alive: AUTH_GATED },
  { id: 'pages', name: 'Pages desk API', group: 'desks', path: '/api/cloud/pages', alive: AUTH_GATED },
  { id: 'email-routing', name: 'Email routing API', group: 'desks', path: '/api/portal/email', alive: AUTH_GATED },
  { id: 'load-balancing', name: 'Load balancing desk API', group: 'desks', path: '/api/portal/network-desk?kind=load-balancing', alive: AUTH_GATED },
  { id: 'spectrum', name: 'Spectrum desk API', group: 'desks', path: '/api/portal/network-desk?kind=spectrum', alive: AUTH_GATED },
  { id: 'wan', name: 'WAN desk API', group: 'desks', path: '/api/portal/network-desk?kind=wan', alive: AUTH_GATED },
  { id: 'routes', name: 'Network routes desk API', group: 'desks', path: '/api/portal/network-desk?kind=network-routes', alive: AUTH_GATED },
  { id: 'dex', name: 'DEX desk API', group: 'desks', path: '/api/portal/network-desk?kind=dex', alive: AUTH_GATED },
  { id: 'secrets', name: 'Secrets runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=secrets', alive: AUTH_GATED },
  { id: 'artifacts', name: 'Artifacts runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=artifacts', alive: AUTH_GATED },
  { id: 'vectorize', name: 'Vectorize runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=vectorize', alive: AUTH_GATED },
  { id: 'd1', name: 'D1 runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=d1', alive: AUTH_GATED },
  { id: 'hyperdrive', name: 'Hyperdrive runtime', group: 'desks', path: '/api/portal/ai-storage-runtime?product=hyperdrive', alive: AUTH_GATED },
  { id: 'alerts', name: 'Alerts API', group: 'desks', path: '/api/portal/alerts', alive: AUTH_GATED },
  { id: 'catalog', name: 'Catalog API', group: 'desks', path: '/api/portal/catalog?kind=all', alive: AUTH_GATED },
  { id: 'domains', name: 'Domains desk API', group: 'desks', path: '/api/portal/domains', alive: AUTH_GATED },
];

export function classifyHttpProbe(status: number | null, alive: number[]): { status: ProbeStatus; detail: string } {
  if (status == null) return { status: 'outage', detail: 'no response' };
  if (alive.includes(status)) {
    return {
      status: 'operational',
      detail: AUTH_GATED.includes(status) ? `route answered HTTP ${status}` : `HTTP ${status}`,
    };
  }
  if (status >= 500) return { status: 'outage', detail: `HTTP ${status}` };
  if (status === 404) return { status: 'outage', detail: 'route missing' };
  return { status: 'degraded', detail: `HTTP ${status}` };
}

function loopbackBase(): string {
  const port = String(process.env.PORT || process.env.NEXT_DEV_PORT || '3000').replace(/[^\d]/g, '') || '3000';
  return `http://127.0.0.1:${port}`;
}

/** Hairpin this process. Local harness never probes the public production host. */
export function resolveMonitorBase(): string {
  const monitor = String(process.env.MONITOR_BASE_URL || '').trim().replace(/\/+$/, '');
  if (monitor) {
    if (/elsxglobal\.com/i.test(monitor) && process.env.NODE_ENV !== 'production') return loopbackBase();
    return monitor.replace(/localhost/i, '127.0.0.1');
  }
  const site = String(process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
  if (!site) return loopbackBase();
  if (/elsxglobal\.com/i.test(site) && process.env.NODE_ENV !== 'production') return loopbackBase();
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(site)) {
    return site.replace(/localhost/i, '127.0.0.1');
  }
  const internal = String(process.env.APP_INTERNAL_URL || '').replace(/\/+$/, '');
  if (internal) return internal;
  if (process.env.NODE_ENV !== 'production') return loopbackBase();
  return site;
}

async function mapPool<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

async function probePathOnce(path: string): Promise<{ status: number | null; latencyMs: number }> {
  const started = Date.now();
  try {
    const res = await fetch(`${resolveMonitorBase()}${path}`, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    await res.body?.cancel().catch(() => undefined);
    return { status: res.status, latencyMs: Date.now() - started };
  } catch {
    return { status: null, latencyMs: Date.now() - started };
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probePath(path: string): Promise<{ status: number | null; latencyMs: number }> {
  const first = await probePathOnce(path);
  if (first.status != null && first.status < 500) return first;
  await wait(400);
  const second = await probePathOnce(path);
  if (second.status != null && second.status < 500) return second;
  if (first.status == null && second.status == null) return second;
  if (second.status != null) return second;
  return first;
}

async function probeTable(table: string, id: string, name: string): Promise<EcosystemProbe> {
  const started = Date.now();
  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !key) {
    return {
      id,
      name,
      group: 'data',
      status: 'unknown',
      latencyMs: null,
      detail: 'database credentials unread',
      live: true,
    };
  }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    await res.body?.cancel().catch(() => undefined);
    const ok = res.ok || res.status === 200;
    return {
      id,
      name,
      group: 'data',
      status: ok ? 'operational' : res.status === 401 || res.status === 403 ? 'outage' : 'degraded',
      latencyMs: Date.now() - started,
      detail: ok ? 'table readable' : `HTTP ${res.status}`,
      live: true,
    };
  } catch {
    return { id, name, group: 'data', status: 'outage', latencyMs: Date.now() - started, detail: 'table unread', live: true };
  }
}

let cachedEcosystem: { at: number; rows: EcosystemProbe[] } | null = null;
let inflightEcosystem: Promise<EcosystemProbe[]> | null = null;

export async function collectEcosystemMonitors(): Promise<EcosystemProbe[]> {
  if (cachedEcosystem && Date.now() - cachedEcosystem.at < 8_000) return cachedEcosystem.rows;
  if (!inflightEcosystem) {
    inflightEcosystem = runEcosystemMonitors()
      .then((rows) => {
        cachedEcosystem = { at: Date.now(), rows };
        return rows;
      })
      .finally(() => {
        inflightEcosystem = null;
      });
  }
  return inflightEcosystem;
}

async function runEcosystemMonitors(): Promise<EcosystemProbe[]> {
  const routeResults = await mapPool(ROUTE_PROBES, PROBE_CONCURRENCY, async (probe) => {
    const result = await probePath(probe.path);
    const classified = classifyHttpProbe(result.status, probe.alive);
    return {
      id: probe.id,
      name: probe.name,
      group: probe.group,
      status: classified.status,
      latencyMs: result.latencyMs,
      detail: sanitizePublicDetail(classified.detail),
      live: true as const,
    };
  });

  const tables = await Promise.all([
    probeTable('hosting_addons', 'addons', 'Add-ons table'),
    probeTable('cloud_catalog_resources', 'catalog-table', 'Catalog table'),
    probeTable('portal_alert_rules', 'alert-rules', 'Alert rules table'),
    probeTable('hosting_plans', 'plans-table', 'Plans table'),
  ]);

  return [...routeResults, ...tables];
}

export function summarizeEcosystem(rows: EcosystemProbe[]) {
  const outages = rows.filter((row) => row.status === 'outage');
  const degraded = rows.filter((row) => row.status === 'degraded');
  return {
    checkedAt: new Date().toISOString(),
    overall: outages.length ? 'outage' : degraded.length ? 'degraded' : 'operational',
    outageCount: outages.length,
    degradedCount: degraded.length,
    monitors: rows,
  };
}
