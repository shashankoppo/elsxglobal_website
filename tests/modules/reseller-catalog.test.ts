import { describe, expect, it } from 'vitest';
import { getResellerCatalog } from '@/lib/modules/reseller/catalog';
import { KIND_SCOPES } from '@/lib/modules/reseller/keys';

describe('Reseller catalog', () => {
  it('returns active plans with paise prices and margin note', () => {
    const cat = getResellerCatalog(20);
    expect(cat.margin_percent).toBe(20);
    expect(cat.plans.length).toBeGreaterThan(0);
    expect(cat.plans.every((p) => Number.isInteger(p.price_monthly_paise))).toBe(true);
    expect(cat.note.toLowerCase()).toContain('hyperscaler');
    expect(cat.note).toMatch(/buyer billing country tax profile/);
    expect(cat.note).toMatch(/Settlement stays INR/);
    expect(cat.note).toMatch(/Automatic bank transfer is not shipped/);
    expect(cat.note).not.toMatch(/18%/);
  });
});

describe('Reseller key scopes', () => {
  it('maps kinds to non-empty scopes', () => {
    expect(KIND_SCOPES.read.length).toBeGreaterThan(0);
    expect(KIND_SCOPES.provision).toContain('reseller.order.create');
    expect(KIND_SCOPES.billing).toContain('reseller.report.export');
  });
});
