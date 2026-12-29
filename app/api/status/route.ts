export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { collectPublicStatus } from '@/lib/health/status';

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
  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, max-age=10, stale-while-revalidate=30',
    },
  });
}
