import { getServiceRoleClient } from '@/lib/supabase/service-role';
import {
  DEFAULT_DNS_NAMESERVERS,
  inventoryNameservers,
  normalizeNameserverList,
} from '@/lib/dns/records';

export async function resolvePlatformNameservers(): Promise<string[]> {
  const fromEnv = normalizeNameserverList(process.env.DNS_NAMESERVERS || '');
  if (fromEnv.length > 0) return fromEnv;

  try {
    const admin = getServiceRoleClient();
    const { data } = await admin.from('provisioning_settings').select('dns_nameservers').eq('id', 1).maybeSingle();
    const fromSettings = normalizeNameserverList((data as { dns_nameservers?: unknown } | null)?.dns_nameservers);
    if (fromSettings.length > 0) return fromSettings;
  } catch {
    /* settings column may be absent on older local schemas */
  }

  return [...DEFAULT_DNS_NAMESERVERS];
}

export async function resolveZoneNameservers(zoneNameservers?: string[] | null): Promise<string[]> {
  const stored = normalizeNameserverList(zoneNameservers);
  if (stored.length > 0) return stored;
  return resolvePlatformNameservers();
}

export function displayNameservers(zoneNameservers?: string[] | null): string[] {
  return inventoryNameservers(zoneNameservers);
}
