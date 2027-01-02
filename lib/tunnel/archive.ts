import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { dropRelay } from '@/lib/tunnel/relay';

export async function persistTunnelRevoke(tunnelId: string, actorId: string): Promise<{ persisted: boolean; detail: string }> {
  const admin = getServiceRoleClient();
  const { data: row } = await admin
    .from('cloud_tunnels')
    .select('id, user_id')
    .eq('id', tunnelId)
    .maybeSingle();
  if (!row?.id) return { persisted: true, detail: 'already_absent' };
  if (String(row.user_id) !== actorId) {
    const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
    if (!(await callerMayOperateCloudOwner(admin, actorId, String(row.user_id)))) {
      return { persisted: false, detail: 'forbidden' };
    }
  }

  (globalThis as unknown as { __vhTunnelCache?: Map<string, unknown> }).__vhTunnelCache?.delete(String(row.id));
  dropRelay(String(row.id));
  const { error } = await admin.from('cloud_tunnels').delete().eq('id', row.id).eq('user_id', row.user_id);
  if (error) return { persisted: false, detail: 'persist_failed' };
  return { persisted: true, detail: 'deleted' };
}
