import { resolveNs, resolveSoa } from 'dns/promises';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { PowerDNSClient } from '@/lib/dns/powerdns';
import { normalizeNameserverList } from '@/lib/dns/records';
import { recordUsage } from '@/lib/orchestration/usageMeter';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

type ZoneRow = {
  id: string;
  tenant_id: string;
  domain: string;
  status: string;
  nameservers?: string[] | null;
  query_count_24h?: number | null;
  query_counter?: number | null;
  sync_status?: string | null;
};

function sameNameservers(live: string[], assigned: string[]): boolean {
  const a = normalizeNameserverList(live).sort();
  const b = normalizeNameserverList(assigned).sort();
  return a.length > 0 && a.length === b.length && a.every((value, index) => value === b[index]);
}

export async function runDnsCollect(): Promise<{
  checked: number;
  activated: number;
  degraded: number;
  reconciled: number;
  metered: number;
}> {
  const admin = getServiceRoleClient();
  const { data } = await admin
    .from('cloud_dns_zones')
    .select('id, tenant_id, domain, status, nameservers, query_count_24h, query_counter, sync_status')
    .in('status', ['pending_delegation', 'active', 'degraded'])
    .limit(500);
  const zones = (data || []) as ZoneRow[];
  const pdns = new PowerDNSClient();
  const configured = await pdns.isConfigured();
  const healthy = configured ? await pdns.isHealthy() : false;

  let activated = 0;
  let degraded = 0;
  let reconciled = 0;
  const listed = configured && healthy ? await pdns.listZones() : { success: false, data: [] as Array<{ name?: string }> };
  const adapterNames = new Set(
    (listed.data || []).map((row) => String(row.name || '').replace(/\.$/, '').toLowerCase())
  );

  for (const zone of zones) {
    const assigned = normalizeNameserverList(zone.nameservers);
    let liveNs: string[] = [];
    try {
      liveNs = await resolveNs(zone.domain);
    } catch {
      liveNs = [];
    }
    const delegated = assigned.length > 0 && sameNameservers(liveNs, assigned);
    let soaOk = false;
    if (delegated) {
      try {
        await resolveSoa(zone.domain);
        soaOk = true;
      } catch {
        soaOk = false;
      }
    }

    let nextStatus = zone.status;
    if (zone.status === 'pending_delegation' && delegated && soaOk) {
      nextStatus = 'active';
      activated += 1;
    } else if (zone.status === 'active' && (!delegated || !soaOk || (configured && !healthy))) {
      nextStatus = 'degraded';
      degraded += 1;
    } else if (zone.status === 'degraded' && delegated && soaOk && (!configured || healthy)) {
      nextStatus = 'active';
      activated += 1;
    }

    let syncStatus = 'pending';
    let syncError: string | null = null;
    let serial: number | null = null;
    if (configured && healthy) {
      const present = Boolean(listed.success && adapterNames.has(zone.domain));
      if (present) {
        serial = await pdns.getZoneSerial(zone.domain);
        syncStatus = 'synced';
        reconciled += 1;
      } else {
        const created = await pdns.createZone(zone.domain, assigned);
        if (created.success) {
          syncStatus = 'synced';
          reconciled += 1;
        } else {
          syncStatus = 'publish_failed';
          syncError = 'adapter_missing_zone';
        }
      }
    } else if (configured && !healthy) {
      syncStatus = 'publish_failed';
      syncError = 'adapter_unreachable';
    } else if (String(zone.sync_status || '') === 'inventory') {
      syncStatus = 'inventory';
    }

    await admin
      .from('cloud_dns_zones')
      .update({
        status: nextStatus,
        sync_status: syncStatus,
        last_sync_error: syncError,
        pdns_serial: serial,
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', zone.id)
      .eq('tenant_id', zone.tenant_id);
  }

  let metered = 0;
  if (configured && healthy) {
    const stats = await pdns.readQueryStatistics();
    // PowerDNS statistics are server-wide. Do not invent per-zone splits.
    if (stats.success && stats.data && zones.length === 1) {
      const zone = zones[0];
      const current = Number(stats.data.queries || 0);
      const previous = zone.query_counter == null ? null : Number(zone.query_counter);
      const delta = previous == null || current < previous ? 0 : current - previous;
      await admin
        .from('cloud_dns_zones')
        .update({
          query_counter: current,
          query_count_24h: delta,
          updated_at: new Date().toISOString(),
        })
        .eq('id', zone.id)
        .eq('tenant_id', zone.tenant_id);
      if (delta > 0) {
        const written = await recordUsage(admin as never, {
          userId: zone.tenant_id,
          productType: 'dns_queries',
          quantity: delta,
          unit: 'requests',
          unitPricePaise: resolveMeterUnitPricePaise('dns_queries'),
        });
        if (written.success) metered = 1;
      }
    }
  }

  return { checked: zones.length, activated, degraded, reconciled, metered };
}
