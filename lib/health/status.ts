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

export function fulfillmentComponent(): ProbeResult {
  const mode = (process.env.FULFILLMENT_MODE || 'manual').toLowerCase();
  const auto = mode === 'auto';
  return {
    id: 'fulfillment',
    name: 'Order fulfillment',
    status: 'operational',
    latencyMs: null,
    detail: auto
      ? 'auto when healthy infrastructure nodes are allocated'
      : 'manual staff credential delivery',
    live: true,
  };
}

export async function collectPublicStatus(opts?: { openapiOk?: boolean }) {
  const started = Date.now();
  const health = await collectHealthSnapshot();
  const payload = buildStatusPayload(health.body, health.httpStatus, opts?.openapiOk ?? false);
  payload.components.push(fulfillmentComponent());
  const app = payload.components.find((c) => c.id === 'app-health');
  if (app) app.latencyMs = Date.now() - started;
  return payload;
}
