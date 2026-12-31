import { collectPublicStatus } from '@/lib/health/status';
import StatusClient from './status-client';
import type { StatusPayload } from '@/lib/health/status-view';

export const dynamic = 'force-dynamic';

export default async function StatusPage() {
  let openapiOk = false;
  try {
    const { getOpenApiSpec } = await import('@/lib/openapi/spec');
    openapiOk = Boolean(getOpenApiSpec()?.openapi);
  } catch {
    openapiOk = false;
  }
  try {
    const initial = await collectPublicStatus({ openapiOk });
    return (
      <StatusClient
        initial={{
          ...initial,
          slaTarget: String(initial.slaTarget),
        }}
      />
    );
  } catch {
    const empty: StatusPayload = {
      overall: 'unknown',
      checkedAt: new Date().toISOString(),
      provenance: 'live',
      slaTarget: 'Unavailable',
      components: [],
      notes: ['The status page could not complete a live probe. Refresh to try again.'],
      summary: { total: 0, operational: 0, degraded: 0, outage: 0, unknown: 0 },
    };
    return <StatusClient initial={empty} />;
  }
}
