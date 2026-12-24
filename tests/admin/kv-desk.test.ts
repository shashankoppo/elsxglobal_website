import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  KV_ENTRY_DETAIL_SELECT,
  KV_ENTRY_LIST_SELECT,
  KV_ENTRY_SIZE_SELECT,
  KV_NAMESPACE_STAFF_SELECT,
  aggregateEntryStats,
  keyMatchesQuery,
  kvInventoryEmptyCopy,
  mapAdminKeyDetail,
  mapAdminKeyIndex,
  mapAdminNamespace,
  namespaceMatchesQuery,
  staffKeysCopy,
  staffKvBackendCopy,
  staffSafeKvRow,
  stripKvSecrets,
  summarizeNamespaces,
} from '@/lib/admin/kvDesk';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin kv desk', () => {
  it('maps stored inventory without values, API keys, dummy namespaces, or edge claims', () => {
    const namespace = mapAdminNamespace(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        name: 'app-config',
        description: 'Checkout flags',
        api_key: 'ns-secret',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      'owner@example.com',
      1,
      18,
      '2026-12-02T00:00:00.000Z',
    );
    expect(namespace.ownerEmail).toBe('owner@example.com');
    expect(namespace.name).toBe('app-config');
    expect(namespace.inventoryStatusLabel).toBe('Inventory recorded');
    expect(namespace.edgeReplication).toBeNull();
    expect(namespace.globalReadsMs).toBeNull();
    expect(JSON.stringify(namespace)).not.toMatch(/ns-secret|api_key/i);
    expect(namespace).not.toHaveProperty('value');

    const key = mapAdminKeyIndex(
      {
        id: '33333333-3333-4333-8333-333333333333',
        namespace_id: namespace.id,
        key: 'checkout:flag',
        value: 'sk_live_customer_secret_value',
        expires_at: null,
        updated_at: '2026-12-02T00:00:00.000Z',
      },
      namespace.name,
      'owner@example.com',
      namespace.tenantId,
      29,
    );
    expect(key.key).toBe('checkout:flag');
    expect(key.sizeBytes).toBe(29);
    expect(key).not.toHaveProperty('value');
    expect(JSON.stringify(key)).not.toMatch(/sk_live_customer_secret_value/);
  });

  it('searches across owner email, tenant, namespace, and key name without indexing values', () => {
    const namespace = mapAdminNamespace(
      {
        id: 'abcd',
        name: 'checkout-flags',
        user_id: 'tenant-9',
        description: 'flags',
      },
      'buyer@example.com',
      1,
      12,
    );
    const key = mapAdminKeyIndex(
      { namespace_id: 'abcd', key: 'feature:checkout', value: 'on-secret-value', updated_at: '2026-12-02' },
      'checkout-flags',
      'buyer@example.com',
      'tenant-9',
      15,
    );
    expect(namespaceMatchesQuery(namespace, 'buyer@')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'tenant-9')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'checkout-flags')).toBe(true);
    expect(namespaceMatchesQuery(namespace, 'missing')).toBe(false);
    expect(keyMatchesQuery(key, 'feature:checkout')).toBe(true);
    expect(keyMatchesQuery(key, 'on-secret-value')).toBe(false);
    expect(keyMatchesQuery(key, 'buyer@')).toBe(true);
  });

  it('strips non-KV secrets, omits values from the staff list select, and keeps values on detail select', () => {
    const cleaned = stripKvSecrets({
      name: 'app-config',
      api_key: 'tok',
      password_hash: 'hash',
      user_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'app-config', user_id: 'u1' });
    expect(KV_NAMESPACE_STAFF_SELECT).not.toMatch(/value|api_key|password|secret|token|hash/i);
    expect(KV_ENTRY_LIST_SELECT).toMatch(/key|expires_at|updated_at/);
    expect(KV_ENTRY_LIST_SELECT).not.toMatch(/\bvalue\b|api_key|password|secret|token|hash/i);
    expect(KV_ENTRY_SIZE_SELECT).toMatch(/\bvalue\b/);
    expect(KV_ENTRY_DETAIL_SELECT).toMatch(/\bvalue\b/);
    expect(staffSafeKvRow({ name: 'app-config', value: 'hidden', api_key: 'tok' })).toEqual({ name: 'app-config' });
  });

  it('keeps empty inventory distinct from a failed load and does not invent dummy namespaces', () => {
    expect(kvInventoryEmptyCopy(false)).toMatchObject({
      title: 'No KV namespaces',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(kvInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(kvInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeNamespaces([])).toMatchObject({ namespaces: 0, keys: 0, recorded: 0 });
    expect(staffKeysCopy(true, 0).detail).toMatch(/nothing is simulated/);
    expect(staffKeysCopy(false, 0).detail).toMatch(/does not invent/);
  });

  it('reports inventory honesty, optional TTL, and 64 KB store limits without edge replication', () => {
    const copy = staffKvBackendCopy();
    expect(copy.edge).toBe(false);
    expect(copy.replication).toBe(false);
    expect(copy.detail).toMatch(/64 KB/);
    expect(copy.detail).toMatch(/not a globally replicated edge KV/);
    expect(copy.detail).toMatch(/does not publish latency maps/);
    const stats = aggregateEntryStats([
      { namespace_id: 'ns1', key: 'live', value: 'abcd', expires_at: null },
      { namespace_id: 'ns1', key: 'gone', value: 'zzzz', expires_at: '2020-01-01T00:00:00.000Z' },
    ]);
    expect(stats.counts.get('ns1')).toMatchObject({ keyCount: 1, sizeBytes: 4 });
    const opened = mapAdminKeyDetail(
      {
        id: 'k1',
        namespace_id: 'ns1',
        key: 'live',
        value: 'abcd',
        expires_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
      'app-config',
      'owner@example.com',
      'u1',
    );
    expect(opened.value).toBe('abcd');
    expect(opened.ttlLabel).toBe('No expiry');
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/kv/page.tsx');
    const desk = read('app/admin/components/kv-desk.tsx');
    const customerKv = read('app/api/cloud/kv/route.ts');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-kv-inventory/);
    expect(adminRoute).toMatch(/KV_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/KV inventory could not be loaded/);
    expect(adminRoute).toMatch(/KV_NAMESPACE_STAFF_SELECT/);
    expect(adminRoute).toMatch(/KV_ENTRY_LIST_SELECT/);
    expect(adminPage).toMatch(/KvDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-kv-inventory/);
    expect(desk).toMatch(/kvInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|global key-value|edge replication fleet/i);
    expect(customerKv).toMatch(/processActionIntent/);
    expect(canPerformAdminAction('ops_admin', 'list-kv-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-kv-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-kv-inventory')).toBe(false);
  });
});
