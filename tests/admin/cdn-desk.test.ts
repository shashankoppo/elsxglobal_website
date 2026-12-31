import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  CDN_STAFF_SELECT,
  cacheTtlLabel,
  cdnInventoryEmptyCopy,
  mapAdminCdnPolicy,
  policyMatchesQuery,
  staffCdnBackendCopy,
  staffSafeCdnRow,
  stripCdnSecrets,
  summarizePolicies,
} from '@/lib/admin/cdnDesk';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin cdn desk', () => {
  it('maps stored inventory without metadata, dummy hits, or a live edge fleet', () => {
    const policy = mapAdminCdnPolicy(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        org_id: '33333333-3333-4333-8333-333333333333',
        name: 'marketing-cache',
        domain: 'cdn.example.com',
        origin_url: 'https://origin.example.com/',
        cache_ttl_seconds: 3600,
        status: 'draft',
        provider: 'manual',
        external_id: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
        metadata: { api_key: 'cdn-secret', cache_hit_rate: 0.98 },
      },
      'owner@example.com',
    );
    expect(policy.ownerEmail).toBe('owner@example.com');
    expect(policy.name).toBe('marketing-cache');
    expect(policy.domain).toBe('cdn.example.com');
    expect(policy.originUrl).toBe('https://origin.example.com/');
    expect(policy.cacheTtlSeconds).toBe(3600);
    expect(policy.inventoryStatusLabel).toBe('Policy stored');
    expect(policy.adapterStatusLabel).toBe('Adapter not attached');
    expect(policy.cacheHitRate).toBeNull();
    expect(policy.pops).toBeNull();
    expect(policy.bandwidthBytes).toBeNull();
    expect(JSON.stringify(policy)).not.toMatch(/cdn-secret|api_key|metadata|0\.98/i);
    expect(policy).not.toHaveProperty('metadata');
  });

  it('searches across owner email, tenant, policy name, and stored domain', () => {
    const policy = mapAdminCdnPolicy(
      {
        id: 'abcd',
        name: 'checkout-assets',
        user_id: 'tenant-9',
        domain: 'assets.example.com',
        cache_ttl_seconds: 300,
        status: 'disabled',
      },
      'buyer@example.com',
    );
    expect(policyMatchesQuery(policy, 'buyer@')).toBe(true);
    expect(policyMatchesQuery(policy, 'tenant-9')).toBe(true);
    expect(policyMatchesQuery(policy, 'checkout-assets')).toBe(true);
    expect(policyMatchesQuery(policy, 'assets.example.com')).toBe(true);
    expect(policyMatchesQuery(policy, 'cdn-secret')).toBe(false);
    expect(policyMatchesQuery(policy, 'missing')).toBe(false);
  });

  it('strips secrets and keeps metadata off the staff select', () => {
    const cleaned = stripCdnSecrets({
      name: 'marketing-cache',
      metadata: { token: 'tok' },
      api_key: 'tok',
      user_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'marketing-cache', user_id: 'u1' });
    expect(CDN_STAFF_SELECT).toMatch(/cache_ttl_seconds|origin_url|domain/);
    expect(CDN_STAFF_SELECT).not.toMatch(/metadata|password|secret|token|hash|api_key/i);
    expect(staffSafeCdnRow({ name: 'marketing-cache', metadata: { hit: 1 }, api_key: 'tok' })).toEqual({
      name: 'marketing-cache',
    });
    expect(cacheTtlLabel(3600)).toMatch(/3600s/);
  });

  it('keeps empty inventory distinct from a failed load and does not invent dummy policies', () => {
    expect(cdnInventoryEmptyCopy(false)).toMatchObject({
      title: 'No CDN policies',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(cdnInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(cdnInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizePolicies([])).toMatchObject({
      policies: 0,
      draft: 0,
      disabled: 0,
      cacheHitRate: null,
      pops: null,
      bandwidthBytes: null,
    });
  });

  it('reports adapter honesty without a live edge push, cache hit fleet, or PoP map', () => {
    const copy = staffCdnBackendCopy();
    expect(copy.fleet).toBe(false);
    expect(copy.cacheHits).toBe(false);
    expect(copy.popMap).toBe(false);
    expect(copy.detail).toMatch(/does not push to a live CDN, publish cache hit rates, or draw a PoP map/);
    expect(copy.meters.cacheHitRate).toBeNull();
    expect(copy.meters.pops).toBeNull();
    expect(copy.honesty).toMatch(/A live global CDN, cache hit rates, and a PoP map are not published/);
  });

  it('keeps the staff desk session-gated and inventory-only', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/cdn/page.tsx');
    const desk = read('app/admin/components/cdn-desk.tsx');
    const customerCdn = read('app/api/cloud/cdn/route.ts');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-cdn-inventory/);
    expect(adminRoute).toMatch(/CDN_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/CDN inventory could not be loaded/);
    expect(adminRoute).toMatch(/CDN_STAFF_SELECT/);
    expect(adminPage).toMatch(/CdnDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-cdn-inventory/);
    expect(desk).toMatch(/cdnInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).toMatch(/Cache hits/);
    expect(desk).toMatch(/Unpublished/);
    expect(desk).not.toMatch(/Play\/Pause|Raw row JSON|cache hit fleet|PoP map is live|hit graph/i);
    expect(customerCdn).toMatch(/CDN_ADAPTER_NOT_CONFIGURED/);
    expect(canPerformAdminAction('ops_admin', 'list-cdn-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-cdn-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-cdn-inventory')).toBe(false);
  });
});
