import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { PRODUCT_DESKS, getProductDesk, searchAdminNavItems } from '@/lib/console/product-desks';

describe('dedicated product desks', () => {
  it('registers first-party desks without competitor names', () => {
    expect(getProductDesk('analytics')?.name).toBe('VaultAnalytics');
    expect(getProductDesk('vdr')?.portalHref).toBe('/portal/vdr');
    expect(getProductDesk('licenses')?.adminHref).toBe('/admin/licenses/');
    expect(getProductDesk('domains')?.portalHref).toBe('/portal/domains');
    const blob = JSON.stringify(PRODUCT_DESKS);
    expect(blob).not.toMatch(/Mixpanel|ConeShare|AWS|GCP|Cloudflare/i);
  });

  it('filters the admin menu by label, manages text, and section', () => {
    const hit = searchAdminNavItems('vaultvdr', ADMIN_NAV);
    expect(hit.some((section) => section.title === 'Licensed products')).toBe(true);
    expect(hit.flatMap((section) => section.items).some((item) => item.id === 'vdr')).toBe(true);
    expect(searchAdminNavItems('', ADMIN_NAV)).toHaveLength(ADMIN_NAV.length);
    expect(searchAdminNavItems('daily operations', ADMIN_NAV).flatMap((section) => section.items).some((item) => item.label === 'Daily operations')).toBe(true);
  });
});
