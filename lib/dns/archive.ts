import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { PowerDNSClient } from '@/lib/dns/powerdns';

export async function persistDnsArchive(zoneId: string, actorId: string): Promise<{ persisted: boolean; detail: string }> {
  const admin = getServiceRoleClient();
  const { data: zone } = await admin
    .from('cloud_dns_zones')
    .select('id, tenant_id, domain')
    .eq('id', zoneId)
    .maybeSingle();
  if (!zone?.id) return { persisted: true, detail: 'already_absent' };
  if (String(zone.tenant_id) !== actorId) {
    const { callerMayOperateCloudOwner } = await import('@/lib/portal/cloudDeskAccess');
    if (!(await callerMayOperateCloudOwner(admin, actorId, String(zone.tenant_id)))) {
      return { persisted: false, detail: 'forbidden' };
    }
  }

  const pdns = new PowerDNSClient();
  if (await pdns.isConfigured()) {
    if (!(await pdns.isHealthy())) return { persisted: false, detail: 'adapter_unreachable' };
    const removed = await pdns.deleteZone(String(zone.domain));
    if (!removed.success) {
      await admin
        .from('cloud_dns_zones')
        .update({
          sync_status: 'delete_failed',
          last_sync_error: 'zone_delete_failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', zone.id);
      return { persisted: false, detail: 'adapter_delete_failed' };
    }
  }

  const { error } = await admin.from('cloud_dns_zones').delete().eq('id', zone.id).eq('tenant_id', zone.tenant_id);
  if (error) return { persisted: false, detail: 'persist_failed' };
  return { persisted: true, detail: 'deleted' };
}
