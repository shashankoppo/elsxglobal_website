import { getClaim } from '@/lib/claims';
import { collectHealthSnapshot, type HealthSnapshot } from '@/lib/health/snapshot';
import { payloadLeaksInternal, sanitizePublicDetail } from '@/lib/health/public';

export type ProbeStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

export type ProbeResult = {
  id: string;
  name: string;
  status: ProbeStatus;
  latencyMs: number | null;
  detail: string;
  live: true;
  group?: string;
};

const CONTROL_PLANE = new Set(['app-health', 'auth', 'database', 'schema', 'openapi']);
const COMMERCE = new Set(['billing', 'fulfillment', 'payments']);
const OPTIONAL = new Set([
  'registrar',
  'mail',
  'dns',
  'nodes',
  'compute',
  'valkey',
  'minio',
  'varnish',
  'nginx-cache',
  'coraza',
  'umami',
  'uptime-kuma',
  'prometheus',
]);

export function groupForProbe(id: string, existing?: string): string {
  if (existing) return existing;
  if (CONTROL_PLANE.has(id)) return 'control-plane';
  if (COMMERCE.has(id)) return 'commerce';
  if (OPTIONAL.has(id)) return 'optional';
  return 'routes';
}

export function summarizeComponents(components: ProbeResult[]) {
  return {
    total: components.length,
    operational: components.filter((row) => row.status === 'operational').length,
    degraded: components.filter((row) => row.status === 'degraded').length,
    outage: components.filter((row) => row.status === 'outage').length,
    unknown: components.filter((row) => row.status === 'unknown').length,
  };
}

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
      group: 'control-plane',
    },
    {
      id: 'auth',
      name: 'Authentication (GoTrue)',
      status: authProbe(health.auth.status),
      latencyMs: null,
      detail: health.auth.status,
      live: true,
      group: 'control-plane',
    },
    {
      id: 'database',
      name: 'Database / PostgREST',
      status: dbProbe(health.database.status),
      latencyMs: health.database.latencyMs >= 0 ? health.database.latencyMs : null,
      detail: health.database.status,
      live: true,
      group: 'control-plane',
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
      group: 'control-plane',
    },
    {
      id: 'openapi',
      name: 'OpenAPI Contract',
      status: openapiOk ? 'operational' : 'outage',
      latencyMs: null,
      detail: openapiOk ? 'generated in-process' : 'unavailable',
      live: true,
      group: 'control-plane',
    },
    {
      id: 'billing',
      name: 'Billing / Payments plane',
      status: schemaStatus === 'operational' && appStatus !== 'outage' ? appStatus : schemaStatus,
      latencyMs: null,
      detail: 'Checkout depends on app health and claim_order_for_fulfillment',
      live: true,
      group: 'commerce',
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
    group: 'commerce',
  };
}

function probeTimeout<T>(work: Promise<T>, ms = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('probe timeout')), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function extraPublicProbes(): Promise<ProbeResult[]> {
  const probes: ProbeResult[] = [];
  try {
    const { loadRegistrarSettings, probeRegistrar, registrarReadiness } = await import('@/lib/domains/registrarDesk');
    const settings = await probeTimeout(loadRegistrarSettings());
    const ready = registrarReadiness(settings);
    if (!ready.enabled) {
      probes.push({
        id: 'registrar',
        name: 'Domain registrar',
        status: 'unknown',
        latencyMs: null,
        detail: 'purchasing disabled',
        live: true,
      });
    } else if (!ready.live) {
      probes.push({
        id: 'registrar',
        name: 'Domain registrar',
        status: 'degraded',
        latencyMs: null,
        detail: `${ready.provider} enabled, not live`,
        live: true,
      });
    } else {
      const started = Date.now();
      const probed = await probeTimeout(probeRegistrar(settings, ready.provider), 8000);
      probes.push({
        id: 'registrar',
        name: 'Domain registrar',
        status: probed.ok ? 'operational' : probed.reachable ? 'degraded' : 'outage',
        latencyMs: Date.now() - started,
        detail: probed.ok ? `${ready.provider} authenticated` : `${ready.provider} probe failed`,
        live: true,
      });
    }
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

  try {
    const { inspectMailTransports } = await import('@/lib/mail/transport');
    const mail = await probeTimeout(inspectMailTransports());
    probes.push({
      id: 'mail',
      name: 'Outbound mail',
      status: mail.ready ? 'operational' : mail.choice === 'auto' ? 'unknown' : 'degraded',
      latencyMs: null,
      detail: mail.detail,
      live: true,
    });
  } catch {
    probes.push({
      id: 'mail',
      name: 'Outbound mail',
      status: 'unknown',
      latencyMs: null,
      detail: 'mail transport unread',
      live: true,
    });
  }

  try {
    const { listAvailablePaymentProviders } = await import('@/lib/payments');
    const providers = await probeTimeout(listAvailablePaymentProviders());
    const ready = providers.filter((row) => row.available).map((row) => row.displayName);
    probes.push({
      id: 'payments',
      name: 'Payment providers',
      status: ready.length ? 'operational' : 'unknown',
      latencyMs: null,
      detail: ready.length ? `${ready.join(' and ')} configured` : 'Razorpay and Stripe are not configured',
      live: true,
    });
  } catch {
    probes.push({
      id: 'payments',
      name: 'Payment providers',
      status: 'unknown',
      latencyMs: null,
      detail: 'payment settings unread',
      live: true,
    });
  }

  try {
    const { computeAgentConfigured, probeComputeAgent } = await import('@/lib/infra/computeAgent');
    if (!computeAgentConfigured()) {
      probes.push({
        id: 'compute',
        name: 'Local Docker compute',
        status: 'unknown',
        latencyMs: null,
        detail: 'compute agent is not configured',
        live: true,
      });
    } else {
      const started = Date.now();
      const health = await probeTimeout(probeComputeAgent());
      probes.push({
        id: 'compute',
        name: 'Local Docker compute',
        status: health.ok ? 'operational' : 'degraded',
        latencyMs: Date.now() - started,
        detail: health.ok
          ? health.docker
            ? 'compute agent answered, Docker available'
            : 'compute agent answered, Docker unavailable'
          : 'compute agent did not answer',
        live: true,
      });
    }
  } catch {
    probes.push({
      id: 'compute',
      name: 'Local Docker compute',
      status: 'unknown',
      latencyMs: null,
      detail: 'compute probe unread',
      live: true,
    });
  }

  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const counts = await probeTimeout(withPgClient(async (client) => {
      const dns = await client.query(`SELECT count(*)::int AS n FROM public.cloud_dns_zones`);
      const nodes = await client.query(
        `SELECT count(*)::int AS n FROM public.infrastructure_nodes WHERE lower(coalesce(status, '')) IN ('active', 'healthy', 'online')`,
      );
      return { dns: Number(dns.rows?.[0]?.n || 0), nodes: Number(nodes.rows?.[0]?.n || 0) };
    }));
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
  try {
    const { redisPing, redisConfigured } = await import('@/lib/oss/redis');
    if (redisConfigured()) {
      const started = Date.now();
      const ok = await probeTimeout(redisPing());
      probes.push({
        id: 'valkey',
        name: 'Valkey / Redis',
        status: ok ? 'operational' : 'degraded',
        latencyMs: Date.now() - started,
        detail: ok ? 'PING answered' : 'configured but did not answer',
        live: true,
      });
    }
  } catch {
    probes.push({
      id: 'valkey',
      name: 'Valkey / Redis',
      status: 'unknown',
      latencyMs: null,
      detail: 'redis probe unread',
      live: true,
    });
  }

  try {
    const { minioAdapterConfigured } = await import('@/lib/storage/objectStore');
    if (minioAdapterConfigured()) {
      const { MinIOClient } = await import('@/lib/storage/minio');
      const started = Date.now();
      const ok = await probeTimeout(new MinIOClient().probeLive());
      probes.push({
        id: 'minio',
        name: 'MinIO object store',
        status: ok ? 'operational' : 'degraded',
        latencyMs: Date.now() - started,
        detail: ok ? 'health live answered' : 'configured but did not answer',
        live: true,
      });
    }
  } catch {
    probes.push({
      id: 'minio',
      name: 'MinIO object store',
      status: 'unknown',
      latencyMs: null,
      detail: 'minio probe unread',
      live: true,
    });
  }

  const ossHttp: Array<{ id: string; name: string; env: string }> = [
    { id: 'varnish', name: 'Varnish / nginx cache', env: 'VARNISH_URL' },
    { id: 'nginx-cache', name: 'nginx cache', env: 'NGINX_CACHE_URL' },
    { id: 'coraza', name: 'Coraza WAF', env: 'CORAZA_URL' },
    { id: 'umami', name: 'Umami analytics', env: 'UMAMI_URL' },
    { id: 'uptime-kuma', name: 'Uptime Kuma', env: 'UPTIME_KUMA_URL' },
    { id: 'prometheus', name: 'Prometheus', env: 'PROMETHEUS_URL' },
  ];
  for (const item of ossHttp) {
    const url = String(process.env[item.env] || '').trim().replace(/\/+$/, '');
    if (!url) continue;
    try {
      const { probeHttp } = await import('@/lib/oss/probe');
      const started = Date.now();
      const ok = await probeHttp(url);
      probes.push({
        id: item.id,
        name: item.name,
        status: ok ? 'operational' : 'degraded',
        latencyMs: Date.now() - started,
        detail: ok ? 'HTTP probe answered' : 'configured but did not answer',
        live: true,
      });
    } catch {
      probes.push({
        id: item.id,
        name: item.name,
        status: 'unknown',
        latencyMs: null,
        detail: 'probe unread',
        live: true,
      });
    }
  }

  return probes;
}

type PublicStatusPayload = ReturnType<typeof buildStatusPayload> & {
  summary: ReturnType<typeof summarizeComponents>;
};

let cachedStatus: { at: number; key: string; value: PublicStatusPayload } | null = null;
let inflightStatus: Promise<PublicStatusPayload> | null = null;

function redactComponents(components: ProbeResult[]): ProbeResult[] {
  return components.map((row) => ({
    ...row,
    group: groupForProbe(row.id, row.group),
    detail: sanitizePublicDetail(row.detail),
  }));
}

export async function collectPublicStatus(opts?: { openapiOk?: boolean }): Promise<PublicStatusPayload> {
  const key = opts?.openapiOk ? 'openapi' : 'no-openapi';
  if (cachedStatus && cachedStatus.key === key && Date.now() - cachedStatus.at < 8_000) {
    return cachedStatus.value;
  }
  if (!inflightStatus) {
    inflightStatus = buildPublicStatus(opts)
      .then((value) => {
        cachedStatus = { at: Date.now(), key, value };
        return value;
      })
      .finally(() => {
        inflightStatus = null;
      });
  }
  return inflightStatus;
}

async function buildPublicStatus(opts?: { openapiOk?: boolean }): Promise<PublicStatusPayload> {
  const started = Date.now();
  const health = await collectHealthSnapshot();
  const payload = buildStatusPayload(health.body, health.httpStatus, opts?.openapiOk ?? false);
  const extras = await extraPublicProbes();
  const { collectEcosystemMonitors } = await import('@/lib/health/ecosystem');
  const ecosystem = await collectEcosystemMonitors();
  payload.components.push(fulfillmentComponent(health.body), ...extras, ...ecosystem);
  const fulfillment = payload.components.find((c) => c.id === 'fulfillment');
  const nodes = payload.components.find((c) => c.id === 'nodes');
  if (fulfillment && nodes?.status === 'degraded' && (process.env.FULFILLMENT_MODE || '').toLowerCase() === 'auto') {
    fulfillment.status = 'degraded';
    fulfillment.detail = 'auto requested, no healthy infrastructure nodes';
  }
  payload.components = redactComponents(payload.components);
  const hasOutage = payload.components.some((c) => c.status === 'outage');
  const optionalUnknown = ['registrar', 'mail', 'dns', 'nodes', 'payments', 'compute', 'valkey', 'minio', 'varnish', 'nginx-cache', 'coraza', 'umami', 'uptime-kuma', 'prometheus'];
  const hasDegraded = payload.components.some((c) => c.status === 'degraded')
    || payload.components.some((c) => c.status === 'unknown' && !optionalUnknown.includes(c.id));
  payload.overall = hasOutage ? 'outage' : hasDegraded ? 'degraded' : 'operational';
  const app = payload.components.find((c) => c.id === 'app-health');
  if (app) app.latencyMs = Date.now() - started;
  const next = { ...payload, summary: summarizeComponents(payload.components) };
  if (payloadLeaksInternal(next)) {
    next.notes = [...next.notes, 'A probe detail was redacted because it named an internal host.'];
    next.components = next.components.map((row) => ({ ...row, detail: sanitizePublicDetail(row.detail) }));
  }
  return next;
}
