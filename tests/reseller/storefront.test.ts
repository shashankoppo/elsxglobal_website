import { describe, expect, it } from 'vitest';
import {
  assertStorefrontSlug,
  publicCatalogForStorefront,
  slugifyStorefront,
} from '@/lib/modules/reseller/storefront';

describe('reseller storefront slug', () => {
  it('slugifies company names', () => {
    expect(slugifyStorefront('Acme Hosting Pvt Ltd')).toBe('acme-hosting-pvt-ltd');
  });

  it('rejects reserved slugs', () => {
    expect(() => assertStorefrontSlug('admin')).toThrow(/reserved/);
    expect(() => assertStorefrontSlug('ab')).toThrow(/at least 3/);
  });

  it('public catalog uses checkout links with the slug and list prices in paise', () => {
    const catalog = publicCatalogForStorefront('acme-host');
    expect(catalog.length).toBeGreaterThan(0);
    expect(catalog[0].price_monthly_paise).toBeGreaterThan(0);
    expect(catalog[0].checkout_href).toContain('reseller=acme-host');
    expect(JSON.stringify(catalog)).not.toMatch(/margin_percent/);
  });
});
