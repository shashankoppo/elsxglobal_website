import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { renderZoneFile, zoneFileName, type ZoneRecord } from '@/lib/dns/zonefile';
import { PowerDNSClient } from '@/lib/dns/powerdns';
import { resolvePlatformNameservers } from '@/lib/dns/nameservers';

export function dnsZoneDir(): string {
  return String(process.env.DNS_ZONE_DIR || '/var/lib/vaulthost/dns-zones').trim();
}

/**
 * Optional local zone-file writer. HTTP VaultDNS mutations publish through
 * PowerDNS directly. This helper never writes a status outside the zone CHECK.
 */
export async function publishStoredZone(domain: string): Promise<{ published: boolean; detail: string }> {
  const zone = domain.replace(/\.$/, '').toLowerCase();
  const admin = getServiceRoleClient();
  const { data: zoneRow } = await admin.from('cloud_dns_zones').select('id, domain, status').eq('domain', zone).maybeSingle();
  if (!zoneRow?.id) return { published: false, detail: 'Zone is not stored.' };
  const { data: records } = await admin
    .from('cloud_dns_records')
    .select('type, name, content, ttl, priority')
    .eq('zone_id', zoneRow.id);
  const file = renderZoneFile(zone, (records || []) as ZoneRecord[]);

  let wroteFile = false;
  try {
    const dir = dnsZoneDir();
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, zoneFileName(zone)), file, 'utf8');
    wroteFile = true;
  } catch {
    wroteFile = false;
  }

  const pdns = new PowerDNSClient();
  let publishedToAdapter = false;
  if (await pdns.isConfigured()) {
    if (!(await pdns.isHealthy())) {
      return { published: wroteFile, detail: 'PowerDNS is configured but did not answer.' };
    }
    const created = await pdns.createZone(zone, await resolvePlatformNameservers());
    publishedToAdapter = Boolean(created.success) || /exist/i.test(String(created.error || ''));
    if (!publishedToAdapter) {
      return { published: false, detail: 'PowerDNS did not publish this zone.' };
    }
  }

  const published = wroteFile || publishedToAdapter;
  if (published) {
    await admin
      .from('cloud_dns_zones')
      .update({
        last_synced_at: new Date().toISOString(),
        sync_status: publishedToAdapter ? 'synced' : 'pending',
        last_sync_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', zoneRow.id);
  }
  return {
    published,
    detail: published
      ? 'Zone file written for the on-deployment DNS publisher.'
      : 'Zone is stored. The DNS publisher directory is not writable yet.',
  };
}

export async function ensurePublishedZone(input: {
  tenantId: string;
  domain: string;
}): Promise<{ zoneId: string | null; published: boolean }> {
  const domain = input.domain.replace(/\.$/, '').toLowerCase();
  const admin = getServiceRoleClient();
  const { data: existing } = await admin.from('cloud_dns_zones').select('id').eq('domain', domain).maybeSingle();
  let zoneId = existing?.id ? String(existing.id) : null;
  if (!zoneId) {
    const { data: created } = await admin
      .from('cloud_dns_zones')
      .insert({
        tenant_id: input.tenantId,
        domain,
        status: 'pending_delegation',
        dnssec_status: 'disabled',
        nameservers: await resolvePlatformNameservers(),
      })
      .select('id')
      .maybeSingle();
    zoneId = created?.id ? String(created.id) : null;
  }
  const published = await publishStoredZone(domain);
  return { zoneId, published: published.published };
}
