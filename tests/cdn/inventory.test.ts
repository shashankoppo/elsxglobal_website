import { describe, expect, it } from 'vitest';
import {
  ADAPTER_ABSENT,
  catalogPlans,
  honestyCopy,
  inventoryStatus,
  inventoryStatusLabel,
  mapPolicy,
  meterCopy,
  runtimeStatusLabel,
  sanitizeCacheTtl,
  sanitizeInventoryStatus,
  sanitizeOriginUrl,
  sanitizePolicyDomain,
  sanitizePolicyName,
} from '@/lib/cdn/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

describe('cdn policy inventory', () => {
  it('validates policy names, domains, origins, and TTL without treating them as live', () => {
    expect(sanitizePolicyName(' Marketing site ')).toBe('Marketing site');
    expect(sanitizePolicyName('a')).toBeNull();
    expect(sanitizePolicyName('bad\nname')).toBeNull();
    expect(sanitizePolicyDomain('')).toBeUndefined();
    expect(sanitizePolicyDomain('CDN.Example.COM')).toBe('cdn.example.com');
    expect(sanitizePolicyDomain('localhost')).toBeNull();
    expect(sanitizePolicyDomain('https://cdn.example.com')).toBeNull();
    expect(sanitizeOriginUrl('')).toBeUndefined();
    expect(sanitizeOriginUrl('https://origin.example.com/app')).toMatch(/^https:\/\/origin\.example\.com\/app/);
    expect(sanitizeOriginUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeOriginUrl('https://user:pass@origin.example.com')).toBeNull();
    expect(sanitizeCacheTtl('')).toBeUndefined();
    expect(sanitizeCacheTtl(3600)).toBe(3600);
    expect(sanitizeCacheTtl(30)).toBeNull();
    expect(sanitizeCacheTtl(90000)).toBeNull();
    expect(sanitizeInventoryStatus('disabled')).toBe('disabled');
    expect(sanitizeInventoryStatus('active')).toBeNull();
  });

  it('does not treat stored policies as a live CDN fleet or published analytics', () => {
    expect(inventoryStatus('draft')).toBe('draft');
    expect(inventoryStatusLabel('draft')).toBe('Policy stored');
    expect(runtimeStatusLabel()).toBe('Adapter not attached');
    expect(ADAPTER_ABSENT.fleet).toBe(false);
    expect(ADAPTER_ABSENT.status).toBe('later');
    expect(ADAPTER_ABSENT.detail).toMatch(/cache hit rates/i);
    expect(meterCopy().cacheHitRate).toBeNull();
    expect(meterCopy().pops).toBeNull();
    expect(honestyCopy()).not.toMatch(/Cloudflare parity is live|global CDN is live/i);
    const view = mapPolicy({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Marketing site',
      domain: 'cdn.example.com',
      origin_url: 'https://origin.example.com/',
      cache_ttl_seconds: 3600,
      status: 'draft',
      provider: 'manual',
    });
    expect(view.cacheHitRate).toBeNull();
    expect(view.pops).toBeNull();
    expect(view.bandwidthBytes).toBeNull();
    expect(view.runtimeStatusLabel).toBe('Adapter not attached');
  });

  it('reads CDN catalog prices from the plan registry', () => {
    const starter = getPlan('cdn-starter');
    expect(starter?.category).toBe('cdn');
    expect(catalogPlans().map((plan) => plan.id)).toContain('cdn-starter');
    expect(catalogPlans()[0]?.monthlyPaise).toBe(starter?.price_monthly_paise);
    expect(catalogPlans().every((plan) => plan.features.every((feature) => !/PoP|cache hit/i.test(feature)))).toBe(true);
  });
});
