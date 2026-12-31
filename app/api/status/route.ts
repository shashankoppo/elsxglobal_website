export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { collectPublicStatus } from '@/lib/health/status';
import { payloadLeaksInternal } from '@/lib/health/public';

/**
 * Public platform status — live in-process probes only (no fabricated uptime %).
 * GET /api/status
 */
export async function GET() {
  let openapiOk = false;
  try {
    const { getOpenApiSpec } = await import('@/lib/openapi/spec');
    openapiOk = Boolean(getOpenApiSpec()?.openapi);
  } catch {
    openapiOk = false;
  }
  const payload = await collectPublicStatus({ openapiOk });
  if (payloadLeaksInternal(payload)) {
    return NextResponse.json(
      {
        overall: 'unknown',
        checkedAt: new Date().toISOString(),
        provenance: 'live',
        slaTarget: payload.slaTarget,
        components: [],
        notes: ['Status probe details were withheld because a row named an internal host.'],
        summary: { total: 0, operational: 0, degraded: 0, outage: 0, unknown: 0 },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, max-age=10, stale-while-revalidate=30',
    },
  });
}
