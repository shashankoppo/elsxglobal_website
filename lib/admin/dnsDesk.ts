/**
 * Staff VaultDNS operator helpers — inventory mapping only.
 * Never returns PowerDNS API keys, invents dummy zones, or claims public resolution.
 */

import { fqdnForRecord, inventoryNameservers } from '@/lib/dns/records';
import { PowerDNSClient } from '@/lib/dns/powerdns';

export const DNS_ZONE_STATUSES = ['active', 'pending_delegation', 'suspended', 'degraded'] as const;
export type DnsZoneStatus = (typeof DNS_ZONE_STATUSES)[number];

export type PowerDnsProbe = {
  configured: boolean;
  reachable: boolean;
};

export type AdminDnsZone = {
  id: string;
  domain: string;
  status: DnsZoneStatus;
  storedStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  dnssec: string;
  nameservers: string[];
  recordCount: number | null;
  createdAt: string;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  publicResolution: null;
  queryGraph: null;
};

export type AdminDnsRecord = {
  id: string;
  zoneId: string;
  type: string;
  name: string;
  fqdn: string;
  content: string;
  ttl: number;
  priority: number | null;
  createdAt: string;
  inventoryStatusLabel: string;
  publicResolution: null;
};

type ZoneRow = {
  id?: unknown;
  tenant_id?: unknown;
  domain?: unknown;
  status?: unknown;
  nameservers?: unknown;
  dnssec_status?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

type RecordRow = {
  id?: unknown;
  zone_id?: unknown;
  tenant_id?: unknown;
  type?: unknown;
  name?: unknown;
  content?: unknown;
  ttl?: unknown;
  priority?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|powerdns/i;
const STATUS_SET = new Set<string>(DNS_ZONE_STATUSES);

/** Explicit staff columns. API keys and backend credentials stay out. */
export const DNS_ZONE_STAFF_SELECT =
  'id, tenant_id, domain, status, nameservers, dnssec_status, created_at, updated_at';

export const DNS_RECORD_STAFF_SELECT =
  'id, zone_id, tenant_id, type, name, content, ttl, priority, created_at';

export const DNS_INVENTORY_LIMIT = 200;
export const DNS_RECORD_SCAN_LIMIT = 2000;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function stripDnsSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { tenant_id?: unknown }): string {
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function zoneStatus(raw: unknown): DnsZoneStatus {
  const status = String(raw || '').trim();
  return STATUS_SET.has(status) ? (status as DnsZoneStatus) : 'pending_delegation';
}

export function inventoryStatusLabel(status: DnsZoneStatus): string {
  if (status === 'pending_delegation') return 'Pending delegation';
  if (status === 'suspended') return 'Suspended';
  if (status === 'degraded') return 'Degraded';
  return 'Inventory recorded';
}

export function runtimeStatusLabel(probe: PowerDnsProbe): string {
  if (probe.configured && probe.reachable) return 'PowerDNS adapter answered';
  if (probe.configured) return 'PowerDNS configured, not reachable';
  return 'PowerDNS not attached';
}

export function storedNameservers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item || '').replace(/\.$/, '').trim()).filter(Boolean);
}

export function staffDnsBackendCopy(probe: PowerDnsProbe) {
  if (probe.configured && probe.reachable) {
    return {
      configured: true,
      reachable: true,
      fleet: false as const,
      anycast: false as const,
      title: 'Configured PowerDNS adapter answered',
      detail:
        'Staff inventory lists stored customer zones across accounts. The adapter health check succeeded. Public resolution still depends on registrar nameserver delegation. This is not a global anycast or BGP DNS network.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      configured: true,
      reachable: false,
      fleet: false as const,
      anycast: false as const,
      title: 'PowerDNS is configured but not reachable',
      detail:
        'Stored zone rows can still be listed. Publication stays unconfirmed until the PowerDNS API answers. Public resolution is not verified here and still depends on registrar delegation.',
    };
  }
  return {
    configured: false,
    reachable: false,
    fleet: false as const,
    anycast: false as const,
    title: 'PowerDNS is not configured',
    detail:
      'Recorded zones are inventory only. The probe does not run until PowerDNS URL and API key are set. This desk does not invent dummy zones, anycast, BGP, or public resolution.',
  };
}

export function dnsInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No DNS zones',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function staffRecordsCopy(available: boolean, rowCount: number) {
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Stored records',
      detail:
        'These rows are type, name, content, and TTL stored for this customer zone. They are not proof of public resolution or a live query graph.',
    };
  }
  if (available) {
    return {
      available: true,
      title: 'No records stored',
      detail:
        'This zone has no stored record rows. Empty is not a public NXDOMAIN, because this desk does not query resolvers.',
    };
  }
  return {
    available: false,
    title: 'Records unavailable',
    detail: 'Record inventory could not be read. The desk does not invent A, CNAME, or TXT rows.',
  };
}

export function mapAdminZone(
  row: ZoneRow,
  probe: PowerDnsProbe,
  ownerEmail: string,
  recordCount: number | null = null,
): AdminDnsZone {
  const status = zoneStatus(row.status);
  const stored = storedNameservers(row.nameservers);
  return {
    id: String(row.id || ''),
    domain: String(row.domain || ''),
    status,
    storedStatus: String(row.status || ''),
    inventoryStatusLabel: inventoryStatusLabel(status),
    runtimeStatusLabel: runtimeStatusLabel(probe),
    dnssec: String(row.dnssec_status || 'disabled'),
    nameservers: stored,
    recordCount,
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    tenantId: String(row.tenant_id || ''),
    ownerEmail: ownerEmail || '',
    publicResolution: null,
    queryGraph: null,
  };
}

export function mapAdminRecord(row: RecordRow, zoneDomain: string, probe: PowerDnsProbe): AdminDnsRecord {
  const name = String(row.name || '');
  const ttl = Number(row.ttl);
  const priority = Number(row.priority);
  return {
    id: String(row.id || ''),
    zoneId: String(row.zone_id || ''),
    type: String(row.type || ''),
    name,
    fqdn: zoneDomain ? fqdnForRecord(name, zoneDomain) : name,
    content: String(row.content || ''),
    ttl: Number.isFinite(ttl) && ttl > 0 ? ttl : 300,
    priority: Number.isFinite(priority) ? priority : null,
    createdAt: row.created_at ? String(row.created_at) : '',
    inventoryStatusLabel: probe.configured ? 'Stored' : 'Inventory only',
    publicResolution: null,
  };
}

export function zoneMatchesQuery(zone: AdminDnsZone, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    zone.domain,
    zone.id,
    zone.tenantId,
    zone.ownerEmail,
    zone.status,
    zone.storedStatus,
    zone.dnssec,
    zone.nameservers.join(' '),
    zone.inventoryStatusLabel,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function recordMatchesQuery(record: AdminDnsRecord, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [record.type, record.name, record.fqdn, record.content, String(record.ttl), record.zoneId]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeZones(zones: AdminDnsZone[]) {
  return {
    zones: zones.length,
    recorded: zones.filter((item) => item.status === 'active').length,
    pending: zones.filter((item) => item.status === 'pending_delegation').length,
    suspended: zones.filter((item) => item.status === 'suspended').length,
    records: zones.reduce((sum, item) => sum + (item.recordCount || 0), 0),
  };
}

export function countRecordsByZone(rows: Array<{ zone_id?: unknown }>): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const id = String(row.zone_id || '');
    if (!id) continue;
    map.set(id, (map.get(id) || 0) + 1);
  }
  return map;
}

export function staffNameserverNote(zone: Pick<AdminDnsZone, 'nameservers' | 'status'>): string {
  if (!zone.nameservers.length) {
    const fallback = inventoryNameservers(null);
    if (!fallback.length) {
      return 'No nameservers are stored on this zone. Public resolution is not verified and depends on registrar delegation.';
    }
    return `No nameservers are stored on this zone row. Platform DNS_NAMESERVERS are ${fallback.join(', ')}. Public resolution still depends on registrar delegation.`;
  }
  return `Stored nameservers: ${zone.nameservers.join(', ')}. Public resolution is not verified and depends on registrar delegation.`;
}

export async function probePowerDns(): Promise<PowerDnsProbe> {
  try {
    const client = new PowerDNSClient();
    const configured = await client.isConfigured();
    if (!configured) return { configured: false, reachable: false };
    try {
      const listed = await client.listZones();
      return { configured: true, reachable: Boolean(listed.success) };
    } catch {
      return { configured: true, reachable: false };
    }
  } catch {
    return { configured: false, reachable: false };
  }
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function staffSafeDnsRow(row: Record<string, unknown>): Record<string, unknown> {
  return stripDnsSecrets(row);
}
