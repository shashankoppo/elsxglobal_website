import { describe, expect, it } from 'vitest';
import { getPlan } from '@/lib/platform/plan-registry';
import {
  assertStorefrontSlug,
  classifyPublicStorefrontLookup,
  publicCatalogForStorefront,
  publicStorefrontHttpStatus,
  slugifyStorefront,
  STOREFRONT_VAULTHOST_CHECKOUT,
} from '@/lib/modules/reseller/storefront';
import type { PublicStorefrontRow } from '@/lib/modules/reseller/storefront-types';

const ACTIVE_ROW: PublicStorefrontRow = {
  storefront_slug: 'acme-host',
  company_name: 'Acme Hosting',
  brand_logo_url: null,
  brand_support_email: null,
  brand_primary_color: '#0ea5e9',
  brand_tagline: 'Managed hosting',
  brand_website_url: null,
  status: 'active',
};

describe('reseller storefront slug', () => {
  it('slugifies company names', () => {
    expect(slugifyStorefront('Acme Hosting Pvt Ltd')).toBe('acme-hosting-pvt-ltd');
  });

  it('rejects reserved slugs', () => {
    expect(() => assertStorefrontSlug('admin')).toThrow(/reserved/);
    expect(() => assertStorefrontSlug('ab')).toThrow(/at least 3/);
  });
});

describe('reseller public catalog desk', () => {
  it('public catalog uses VaultHost checkout links, registry list prices, and no wholesale margin', () => {
    const catalog = publicCatalogForStorefront('acme-host');
    expect(catalog.length).toBeGreaterThan(0);
    expect(catalog[0].price_monthly_paise).toBeGreaterThan(0);
    expect(catalog.some((item) => item.category === 'reseller')).toBe(false);
    expect(catalog.some((item) => item.category === 'marketplace')).toBe(false);
    expect(JSON.stringify(catalog)).not.toMatch(/margin_percent/);
    expect(JSON.stringify(catalog)).not.toMatch(/wholesale/i);

    for (const item of catalog) {
      const plan = getPlan(item.id);
      expect(plan).toBeTruthy();
      expect(item.price_monthly_paise).toBe(plan!.price_monthly_paise);
      expect(item.price_annual_paise).toBe(plan!.price_annual_paise ?? null);
      expect(item.checkout_href.startsWith(STOREFRONT_VAULTHOST_CHECKOUT)).toBe(true);
      expect(item.checkout_href).toContain('reseller=acme-host');
      expect(item.checkout_href).not.toMatch(/^\/r\//);
    }
  });

  it('classifies an unknown slug without inventing an office', () => {
    const lookup = classifyPublicStorefrontLookup({ slugRaw: 'missing-office', row: null });
    expect(lookup.gate).toBe('unknown');
    expect(lookup.storefront).toBeNull();
    expect(publicStorefrontHttpStatus(lookup.gate)).toBe(404);
  });

  it('classifies a blocked office separately from an unknown slug', () => {
    const lookup = classifyPublicStorefrontLookup({
      slugRaw: 'acme-host',
      row: { ...ACTIVE_ROW, status: 'suspended' },
    });
    expect(lookup.gate).toBe('blocked');
    expect(lookup.storefront).toBeNull();
    expect(publicStorefrontHttpStatus(lookup.gate)).toBe(403);
  });

  it('blocks a public storefront when the panel license is not allowed', () => {
    const lookup = classifyPublicStorefrontLookup({
      slugRaw: 'acme-host',
      row: { ...ACTIVE_ROW, license_allowed: false },
    });
    expect(lookup.gate).toBe('blocked');
    expect(lookup.storefront).toBeNull();
  });

  it('classifies an invalid slug before treating it as unknown', () => {
    const lookup = classifyPublicStorefrontLookup({ slugRaw: 'ab', row: null });
    expect(lookup.gate).toBe('invalid');
    expect(publicStorefrontHttpStatus(lookup.gate)).toBe(400);
  });

  it('opens a ready catalog for an active office and keeps checkout on VaultHost', () => {
    const lookup = classifyPublicStorefrontLookup({ slugRaw: 'acme-host', row: ACTIVE_ROW });
    expect(lookup.gate).toBe('ready');
    expect(lookup.storefront?.company_name).toBe('Acme Hosting');
    expect(lookup.storefront?.catalog.length).toBeGreaterThan(0);
    expect(lookup.storefront?.catalog.every((plan) => plan.checkout_href.startsWith('/vaulthost/checkout/'))).toBe(
      true
    );
    expect(JSON.stringify(lookup.storefront)).not.toMatch(/18%/);
    expect(lookup.storefront?.site?.heroHeadline).toBe('Acme Hosting');
    expect(lookup.storefront?.site?.published).toBe(true);
  });

  it('blocks an unpublished partner site', () => {
    const lookup = classifyPublicStorefrontLookup({
      slugRaw: 'acme-host',
      row: { ...ACTIVE_ROW, site_config: { published: false } },
    });
    expect(lookup.gate).toBe('blocked');
    expect(lookup.storefront).toBeNull();
  });
});
