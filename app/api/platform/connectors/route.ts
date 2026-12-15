import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';
import { connectorMatrix, listConnectors } from '@/lib/modules/connectors';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

  const url = new URL(request.url);
  const health = url.searchParams.get('health') === '1';
  const family = url.searchParams.get('family') || undefined;
  const status = url.searchParams.get('status') || undefined;

  if (health) {
    const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
    if (!isStaffAdminFromAppMetadata(data.user)) {
      return err('FORBIDDEN', 'Connector health matrix is staff-only', { status: 403 });
    }
    return ok({ connectors: await connectorMatrix() });
  }

  // Public authenticated catalog (no secrets) — honest STATUS for each connector
  const connectors = listConnectors({ family, status }).map((c) => ({
    id: c.id,
    name: c.name,
    family: c.family,
    status: c.status,
    capabilities: c.capabilities,
    summary: c.summary,
    auth: c.auth,
  }));
  return ok({ connectors });
}
