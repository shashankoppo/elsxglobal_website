import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import { isTier1AutoExecute } from '@/lib/action-gateway/tier1-auto';
import {
  DNS_RECORD_STAFF_SELECT,
  DNS_ZONE_STAFF_SELECT,
  dnsInventoryEmptyCopy,
  mapAdminRecord,
  mapAdminZone,
  staffDnsBackendCopy,
  staffNameserverNote,
  staffRecordsCopy,
  stripDnsSecrets,
  summarizeZones,
  zoneMatchesQuery,
} from '@/lib/admin/dnsDesk';

const ROOT = process.cwd();
const idleProbe = { configured: false, reachable: false };

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin dns desk', () => {
  it('maps stored inventory without API keys, dummy zones, or public resolution', () => {
    const zone = mapAdminZone(
      {
        id: '11111111-1111-4111-8111-111111111111',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        domain: 'customer.example',
        status: 'pending_delegation',
        nameservers: ['ns1.vaulthost.cloud', 'ns2.vaulthost.cloud'],
        dnssec_status: 'disabled',
        powerdns_api_key: 'pdns-secret-key',
        api_key: 'another-secret',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      idleProbe,
      'owner@example.com',
      1,
    );
    expect(zone.ownerEmail).toBe('owner@example.com');
    expect(zone.domain).toBe('customer.example');
    expect(zone.inventoryStatusLabel).toBe('Pending delegation');
    expect(zone.runtimeStatusLabel).toBe('PowerDNS not attached');
    expect(zone.publicResolution).toBeNull();
    expect(zone.queryGraph).toBeNull();
    expect(JSON.stringify(zone)).not.toMatch(/pdns-secret-key|another-secret|powerdns_api_key|api_key/i);
    expect(zone).not.toHaveProperty('api_key');
  });

  it('searches across owner email, tenant, zone name, and nameservers', () => {
    const zone = mapAdminZone(
      {
        id: 'abcd',
        domain: 'checkout.example',
        tenant_id: 'tenant-9',
        status: 'active',
        nameservers: ['ns1.example.net'],
      },
      idleProbe,
      'buyer@example.com',
      2,
    );
    expect(zoneMatchesQuery(zone, 'buyer@')).toBe(true);
    expect(zoneMatchesQuery(zone, 'tenant-9')).toBe(true);
    expect(zoneMatchesQuery(zone, 'checkout.example')).toBe(true);
    expect(zoneMatchesQuery(zone, 'ns1.example.net')).toBe(true);
    expect(zoneMatchesQuery(zone, 'missing')).toBe(false);
  });

  it('strips PowerDNS secrets and omits them from the staff select', () => {
    const cleaned = stripDnsSecrets({
      domain: 'customer.example',
      powerdns_api_key: 'pdns-secret-key',
      api_key: 'tok',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ domain: 'customer.example', tenant_id: 'u1' });
    expect(DNS_ZONE_STAFF_SELECT).not.toMatch(/api_key|password|secret|token|query_count/i);
    expect(DNS_RECORD_STAFF_SELECT).toMatch(/type|name|content|ttl/);
    expect(DNS_RECORD_STAFF_SELECT).not.toMatch(/api_key|password|secret/i);
  });

  it('keeps empty inventory distinct from a failed load and does not invent dummy zones', () => {
    expect(dnsInventoryEmptyCopy(false)).toMatchObject({
      title: 'No DNS zones',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(dnsInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(dnsInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeZones([])).toMatchObject({ zones: 0, recorded: 0, pending: 0, records: 0 });
    expect(staffRecordsCopy(true, 0).detail).toMatch(/does not query resolvers/);
    expect(staffRecordsCopy(false, 0).detail).toMatch(/does not invent/);
  });

  it('reports PowerDNS probe honesty and does not invent public resolution', () => {
    const absent = staffDnsBackendCopy(idleProbe);
    expect(absent.fleet).toBe(false);
    expect(absent.anycast).toBe(false);
    expect(absent.detail).toMatch(/does not run until PowerDNS URL and API key are set/);
    expect(absent.detail).toMatch(/does not invent dummy zones, anycast, BGP, or public resolution/);
    const live = staffDnsBackendCopy({ configured: true, reachable: true });
    expect(live.fleet).toBe(false);
    expect(live.detail).toMatch(/registrar nameserver delegation/);
    expect(live.detail).toMatch(/not a global anycast or BGP DNS network/);
    const waiting = mapAdminZone({ id: 'z1', domain: 'pending.example', status: 'pending_delegation' }, idleProbe, '');
    expect(waiting.inventoryStatusLabel).toBe('Pending delegation');
    expect(waiting.publicResolution).toBeNull();
    expect(staffNameserverNote(waiting)).toMatch(/Public resolution is not verified|depends on registrar/);
    const record = mapAdminRecord(
      { id: 'r1', zone_id: 'z1', type: 'A', name: 'www', content: '203.0.113.10', ttl: 300 },
      'pending.example',
      idleProbe,
    );
    expect(record.fqdn).toBe('www.pending.example');
    expect(record.inventoryStatusLabel).toBe('Inventory only');
    expect(record.publicResolution).toBeNull();
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/dns/page.tsx');
    const recordsPage = read('app/admin/dns-records/page.tsx');
    const desk = read('app/admin/components/dns-desk.tsx');
    const customerDns = read('app/api/cloud/dns/route.ts');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-dns-inventory/);
    expect(adminRoute).toMatch(/DNS_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/DNS inventory could not be loaded/);
    expect(adminRoute).toMatch(/DNS_ZONE_STAFF_SELECT/);
    expect(adminRoute).toMatch(/probePowerDns/);
    expect(adminPage).toMatch(/DnsDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(recordsPage).toMatch(/DnsDesk/);
    expect(recordsPage).toMatch(/mode="records"/);
    expect(recordsPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-dns-inventory/);
    expect(desk).toMatch(/dnsInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|anycast fleet|dummy zone/i);
    expect(customerDns).toMatch(/processActionIntent/);
    expect(customerDns).toMatch(/create_record/);
    expect(isTier1AutoExecute('dns', 'create_record')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'list-dns-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-dns-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-dns-inventory')).toBe(false);
  });
});
