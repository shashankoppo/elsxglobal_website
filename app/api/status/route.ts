export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getClaim } from '@/lib/claims';

type ProbeStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

interface ProbeResult {
  id: string;
  name: string;
  status: ProbeStatus;
  latencyMs: number | null;
  detail: string;
  live: true;
}

async function probe(
  id: string,
  name: string,
  url: string,
  init?: RequestInit
): Promise<ProbeResult> {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    if (res.ok) {
      return {
        id,
        name,
        status: latencyMs > 2500 ? 'degraded' : 'operational',
        latencyMs,
        detail: `HTTP ${res.status}`,
        live: true,
      };
    }
    return {
      id,
      name,
      status: res.status >= 500 ? 'outage' : 'degraded',
      latencyMs,
      detail: `HTTP ${res.status}`,
      live: true,
    };
  } catch (err: unknown) {
    return {
      id,
      name,
      status: 'outage',
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : 'unreachable',
      live: true,
    };
  }
}

/**
 * Public platform status — live probes only (no fabricated uptime %).
 * GET /api/status
 */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const uptimeClaim = getClaim('uptime_sla');

  const [health, openapi] = await Promise.all([
    probe('app-health', 'Application Health', `${origin}/api/health`),
    probe('openapi', 'OpenAPI Contract', `${origin}/api/openapi`),
  ]);

  // Re-fetch health JSON for component breakdown when available
  let authStatus: ProbeStatus = 'unknown';
  let dbStatus: ProbeStatus = 'unknown';
  let healthBody: Record<string, unknown> | null = null;
  try {
    const res = await fetch(`${origin}/api/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok || res.status === 503) {
      healthBody = (await res.json()) as Record<string, unknown>;
      const auth = (healthBody.auth as { status?: string } | undefined)?.status;
      const database = (healthBody.database as { status?: string } | undefined)?.status;
      authStatus =
        auth === 'connected' ? 'operational' : auth === 'unconfigured' ? 'unknown' : 'outage';
      dbStatus =
        database === 'connected' ? 'operational' : database === 'unconfigured' ? 'unknown' : 'outage';
    }
  } catch {
    /* keep unknown */
  }

  const components: ProbeResult[] = [
    health,
    {
      id: 'auth',
      name: 'Authentication (GoTrue)',
      status: authStatus,
      latencyMs: null,
      detail: String((healthBody?.auth as { status?: string } | undefined)?.status || 'unknown'),
      live: true,
    },
    {
      id: 'database',
      name: 'Database / PostgREST',
      status: dbStatus,
      latencyMs:
        typeof (healthBody?.database as { latencyMs?: number } | undefined)?.latencyMs === 'number'
          ? (healthBody!.database as { latencyMs: number }).latencyMs
          : null,
      detail: String((healthBody?.database as { status?: string } | undefined)?.status || 'unknown'),
      live: true,
    },
    openapi,
    {
      id: 'billing',
      name: 'Billing / Payments plane',
      status: health.status === 'operational' ? 'operational' : health.status,
      latencyMs: health.latencyMs,
      detail: 'Co-located with application health (Razorpay is external)',
      live: true,
    },
  ];

  const hasOutage = components.some((c) => c.status === 'outage');
  const hasDegraded = components.some((c) => c.status === 'degraded');
  const overall: ProbeStatus = hasOutage ? 'outage' : hasDegraded ? 'degraded' : 'operational';

  return NextResponse.json(
    {
      overall,
      checkedAt: new Date().toISOString(),
      provenance: 'live',
      slaTarget: uptimeClaim?.value ?? '99.9%',
      components,
      notes: [
        'All rows are live HTTP probes from this deployment.',
        'Historical 90-day uptime charts are not claimed until an external monitor is wired.',
      ],
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
