import { getClaim } from '@/lib/claims';
import { collectHealthSnapshot, type HealthSnapshot } from '@/lib/health/snapshot';

export type ProbeStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

export type ProbeResult = {
  id: string;
  name: string;
  status: ProbeStatus;
  latencyMs: number | null;
  detail: string;
  live: true;
};

function authProbe(status: string): ProbeStatus {
  if (status === 'connected') return 'operational';
  if (status === 'unconfigured') return 'unknown';
  return 'outage';
}

function dbProbe(status: string): ProbeStatus {
  if (status === 'connected') return 'operational';
  if (status === 'unconfigured') return 'unknown';
  return 'outage';
}

export function buildStatusPayload(health: HealthSnapshot, httpStatus: number, openapiOk: boolean) {
  const appStatus: ProbeStatus =
    httpStatus === 200 && health.status === 'healthy'
      ? 'operational'
      : httpStatus === 200
        ? 'degraded'
        : 'outage';

  const schemaStatus: ProbeStatus = health.schema.ready
    ? health.schema.claimFunction
      ? 'operational'
      : 'degraded'
    : 'outage';

  const components: ProbeResult[] = [
    {
      id: 'app-health',
      name: 'Application Health',
      status: appStatus,
      latencyMs: health.database.latencyMs >= 0 ? health.database.latencyMs : null,
      detail: health.status,
      live: true,
    },
    {
      id: 'auth',
      name: 'Authentication (GoTrue)',
      status: authProbe(health.auth.status),
      latencyMs: null,
      detail: health.auth.status,
      live: true,
    },
    {
      id: 'database',
      name: 'Database / PostgREST',
      status: dbProbe(health.database.status),
      latencyMs: health.database.latencyMs >= 0 ? health.database.latencyMs : null,
      detail: health.database.status,
      live: true,
    },
    {
      id: 'schema',
      name: 'Commerce schema / order claim',
      status: schemaStatus,
      latencyMs: null,
      detail: health.schema.ready
        ? health.schema.claimFunction
          ? 'ready'
          : 'claim function missing'
        : 'schema not ready',
      live: true,
    },
    {
      id: 'openapi',
      name: 'OpenAPI Contract',
      status: openapiOk ? 'operational' : 'outage',
      latencyMs: null,
      detail: openapiOk ? 'generated in-process' : 'unavailable',
      live: true,
    },
    {
      id: 'billing',
      name: 'Billing / Payments plane',
      status: schemaStatus === 'operational' && appStatus !== 'outage' ? appStatus : schemaStatus,
      latencyMs: null,
      detail: 'Checkout depends on app health and claim_order_for_fulfillment',
      live: true,
    },
  ];

  const hasOutage = components.some((c) => c.status === 'outage');
  const hasDegraded = components.some((c) => c.status === 'degraded' || c.status === 'unknown');
  const overall: ProbeStatus = hasOutage ? 'outage' : hasDegraded ? 'degraded' : 'operational';
  const uptimeClaim = getClaim('uptime_sla');

  return {
    overall,
    checkedAt: new Date().toISOString(),
    provenance: 'live',
    slaTarget: uptimeClaim?.value ?? '99.9%',
    components,
    notes: [
      'All rows are live in-process probes from this deployment.',
      'Historical 90-day uptime charts are not claimed until an external monitor is wired.',
      'CDN/WAF edge push and auto-provisioning are reported on their admin desks, not as global fleet health.',
    ],
  };
}

export function fulfillmentComponent(health?: Pick<HealthSnapshot, 'database' | 'schema'>): ProbeResult {
  const mode = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase();
  const auto = mode === 'auto';
  const modeDetail = auto
    ? 'auto when healthy infrastructure nodes are allocated'
    : 'manual staff credential delivery';
  let status: ProbeStatus = 'operational';
  let detail = modeDetail;
  if (health) {
    if (health.database.status !== 'connected' && health.database.status !== 'unconfigured') {
      status = 'outage';
      detail = 'database unavailable';
    } else if (health.database.status === 'unconfigured' || !health.schema.ready || !health.schema.claimFunction) {
      status = 'degraded';
      detail = health.schema.claimFunction ? 'commerce schema is not ready' : 'order claim path is not ready';
    }
  }
  return {
    id: 'fulfillment',
    name: 'Order fulfillment',
    status,
    latencyMs: null,
    detail,
    live: true,
  };
}

async function extraPublicProbes(): Promise<ProbeResult[]> {
  const probes: ProbeResult[] = [];
  try {
    const { loadRegistrarSettings, registrarReadiness } = await import('@/lib/domains/registrarDesk');
    const ready = registrarReadiness(await loadRegistrarSettings());
    probes.push({
      id: 'registrar',
      name: 'Domain registrar',
      status: ready.live ? 'operational' : ready.enabled ? 'degraded' : 'unknown',
      latencyMs: null,
      detail: ready.live ? 'live' : ready.enabled ? 'enabled, not live' : 'purchasing disabled',
      live: true,
    });
  } catch {
    probes.push({
      id: 'registrar',
      name: 'Domain registrar',
      status: 'unknown',
      latencyMs: null,
      detail: 'settings unread',
      live: true,
    });
  }

  const smtp = Boolean((process.env.SMTP_HOST || '').trim() || (process.env.RESEND_API_KEY || '').trim());
  probes.push({
    id: 'mail',
    name: 'Outbound mail',
    status: smtp ? 'operational' : 'unknown',
    latencyMs: null,
    detail: smtp ? 'SMTP or Resend is configured on the app' : 'SMTP_HOST and RESEND_API_KEY are unset',
    live: true,
  });

  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const counts = await withPgClient(async (client) => {
      const dns = await client.query(`SELECT count(*)::int AS n FROM public.cloud_dns_zones`);
      const nodes = await client.query(
        `SELECT count(*)::int AS n FROM public.infrastructure_nodes WHERE lower(coalesce(status, '')) IN ('active', 'healthy', 'online')`,
      );
      return { dns: Number(dns.rows?.[0]?.n || 0), nodes: Number(nodes.rows?.[0]?.n || 0) };
    });
    probes.push({
      id: 'dns',
      name: 'DNS inventory',
      status: 'operational',
      latencyMs: null,
      detail: `${counts.dns} stored zones`,
      live: true,
    });
    const auto = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase() === 'auto';
    probes.push({
      id: 'nodes',
      name: 'Infrastructure nodes',
      status: auto ? (counts.nodes > 0 ? 'operational' : 'degraded') : counts.nodes > 0 ? 'operational' : 'unknown',
      latencyMs: null,
      detail: `${counts.nodes} active nodes`,
      live: true,
    });
  } catch {
    probes.push({
      id: 'dns',
      name: 'DNS inventory',
      status: 'unknown',
      latencyMs: null,
      detail: 'inventory unread',
      live: true,
    });
    probes.push({
      id: 'nodes',
      name: 'Infrastructure nodes',
      status: 'unknown',
      latencyMs: null,
      detail: 'nodes unread',
      live: true,
    });
  }
  return probes;
}

export async function collectPublicStatus(opts?: { openapiOk?: boolean }) {
  const started = Date.now();
  const health = await collectHealthSnapshot();
  const payload = buildStatusPayload(health.body, health.httpStatus, opts?.openapiOk ?? false);
  const extras = await extraPublicProbes();
  payload.components.push(fulfillmentComponent(health.body), ...extras);
  const fulfillment = payload.components.find((c) => c.id === 'fulfillment');
  const nodes = payload.components.find((c) => c.id === 'nodes');
  if (fulfillment && nodes?.status === 'degraded' && (process.env.FULFILLMENT_MODE || '').toLowerCase() === 'auto') {
    fulfillment.status = 'degraded';
    fulfillment.detail = 'auto requested, no healthy infrastructure nodes';
  }
  const hasOutage = payload.components.some((c) => c.status === 'outage');
  const hasDegraded = payload.components.some((c) => c.status === 'degraded')
    || payload.components.some((c) => c.status === 'unknown' && !['registrar', 'mail', 'dns', 'nodes'].includes(c.id));
  payload.overall = hasOutage ? 'outage' : hasDegraded ? 'degraded' : 'operational';
  const app = payload.components.find((c) => c.id === 'app-health');
  if (app) app.latencyMs = Date.now() - started;
  return payload;
}
