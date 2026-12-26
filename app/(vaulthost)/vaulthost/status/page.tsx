import { collectPublicStatus } from '@/lib/health/status';
import StatusClient from './status-client';

export const dynamic = 'force-dynamic';

export default async function StatusPage() {
  let openapiOk = false;
  try {
    const { getOpenApiSpec } = await import('@/lib/openapi/spec');
    openapiOk = Boolean(getOpenApiSpec()?.openapi);
  } catch {
    openapiOk = false;
  }
  const initial = await collectPublicStatus({ openapiOk });
  return (
    <StatusClient
      initial={{
        ...initial,
        slaTarget: String(initial.slaTarget),
      }}
    />
  );
}
