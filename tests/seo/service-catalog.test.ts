import { describe, expect, it } from 'vitest';
import {
  getServiceLanding,
  listAllPublicServices,
  listCatalogPages,
  listDocsLandings,
  listEnterpriseLandings,
  listServiceSeoRoutes,
} from '@/lib/seo/service-catalog';
import { allIndexableRoutes } from '@/lib/seo/routes';

describe('service catalog SEO', () => {
  it('gives deal room, reseller, and hubs dedicated landings', () => {
    expect(getServiceLanding('/vaulthost/deal-room')?.title).toMatch(/Deal rooms/i);
    expect(getServiceLanding('/vaulthost/reseller')?.path).toBe('/vaulthost/reseller');
    expect(getServiceLanding('/sops')?.slug).toBe('sops');
    expect(getServiceLanding('/sops')?.title).toMatch(/customer, partner, and staff runbooks/i);
    expect(getServiceLanding('/manuals')?.slug).toBe('manuals');
    expect(getServiceLanding('/manuals')?.title).toMatch(/how to use shipped/i);
    expect(getServiceLanding('/docs')?.slug).toBe('docs');
    expect(getServiceLanding('/docs')?.title).toMatch(/shipped manuals, partner HTTP notes/i);
    expect(getServiceLanding('/partners')?.slug).toBe('partners');
    expect(getServiceLanding('/partners')?.title).toMatch(/apply, then staff authorize/i);
    expect(listCatalogPages().length).toBe(0);
    expect(listCatalogPages().some((page) => page.path === '/sops')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/manuals')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/partners')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/services')).toBe(false);
    expect(getServiceLanding('/vaulthost/services')?.title).toMatch(/shipped landings/i);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/onion')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/backup')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/reseller')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/retainers')).toBe(false);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/deal-room')).toBe(false);
    expect(getServiceLanding('/vaulthost/onion')?.title).toMatch(/staff-recorded hostname inventory/i);
    expect(getServiceLanding('/vaulthost/onion')?.steps[0]?.text).toMatch(/buyer billing country/i);
    expect(JSON.stringify(getServiceLanding('/vaulthost/onion')?.steps)).not.toMatch(/GST is extra/i);
    expect(JSON.stringify(getServiceLanding('/vaulthost/cdn'))).not.toMatch(/Checkout is INR plus GST/i);
    expect(JSON.stringify(getServiceLanding('/vaulthost/cdn'))).toMatch(/buyer country/i);
    expect(JSON.stringify(getServiceLanding('/vaulthost/retainers'))).not.toMatch(/Checkout is INR plus GST/i);
    expect(getServiceLanding('/vaulthost/backup')?.title).toMatch(/staff-scoped account product/i);
    expect(getServiceLanding('/vaulthost/reseller')?.title).toMatch(/authorized partner inventory/i);
    expect(getServiceLanding('/vaulthost/partner-api')?.title).toMatch(/reseller HTTP after staff authorize/i);
    expect(listCatalogPages().some((page) => page.path === '/vaulthost/partner-api')).toBe(false);
    expect(getServiceLanding('/vaulthost/retainers')?.title).toMatch(/staff-hour retainers/i);
    expect(getServiceLanding('/vaulthost/deal-room')?.title).toMatch(/signed-in notes/i);
  });

  it('keeps titles unique across public service landings', () => {
    const titles = listAllPublicServices().map((s) => s.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('indexes new landings in sitemap routes', () => {
    const paths = new Set([
      ...allIndexableRoutes().map((r) => r.path),
      ...listServiceSeoRoutes().map((r) => r.path),
    ]);
    for (const path of [
      '/vaulthost/services',
      '/vaulthost/deal-room',
      '/vaulthost/cdn',
      '/vaulthost/waf',
      '/vaulthost/onion',
      '/vaulthost/backup',
      '/sops',
      '/manuals',
      '/docs',
      '/partners',
      '/services/ai-ml/generative-ai',
      '/docs/api',
      '/vaulthost/vps',
      '/vaulthost/plans',
      '/vaulthost/email',
      '/services/tech',
    ]) {
      expect(paths.has(path)).toBe(true);
    }
    expect(paths.has('/docs/admin')).toBe(false);
  });

  it('gives enterprise and docs landings unique catalog records', () => {
    expect(getServiceLanding('/services/custom-software/mobile-apps')?.title).toMatch(/Mobile App/i);
    expect(getServiceLanding('/docs/admin')?.noIndex).toBe(true);
    expect(listEnterpriseLandings().length).toBeGreaterThanOrEqual(12);
    expect(listDocsLandings().every((d) => d.path !== '/docs/admin')).toBe(true);
    const titles = [
      ...listAllPublicServices(),
      ...listEnterpriseLandings(),
      ...listDocsLandings(),
    ].map((s) => s.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('does not claim a live global CDN or certified ISO on new landings', () => {
    const cdn = getServiceLanding('/vaulthost/cdn');
    const deal = getServiceLanding('/vaulthost/deal-room');
    expect(cdn?.honesty?.toLowerCase()).toContain('coverage');
    expect(deal?.faqs.some((f) => f.answer.includes('ISO 27001-aligned'))).toBe(true);
    expect(JSON.stringify(cdn)).not.toMatch(/ISO 27001 Certified/i);
    const dealPublic = JSON.stringify({
      title: deal?.title,
      description: deal?.description,
      headline: deal?.headline,
      intro: deal?.intro,
      features: deal?.features,
      steps: deal?.steps,
      faqs: deal?.faqs,
    });
    expect(dealPublic).not.toMatch(/ConeShare/i);
    expect(dealPublic).not.toMatch(/LiteLLM|Guacamole|pg_dump/i);
  });
});
