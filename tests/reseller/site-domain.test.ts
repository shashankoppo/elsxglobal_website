import { describe, expect, it } from 'vitest';
import { assertCustomDomain, isPlatformHostname, normalizeCustomDomain } from '@/lib/modules/reseller/hosts';
import { defaultResellerSiteConfig, normalizeResellerSiteConfig } from '@/lib/modules/reseller/site';

describe('reseller website config', () => {
  it('fills defaults and clips unsafe nav hrefs', () => {
    const defaults = defaultResellerSiteConfig({ companyName: 'Acme Hosting', tagline: 'Managed hosting' });
    const site = normalizeResellerSiteConfig(
      {
        template: 'studio',
        heroHeadline: 'Acme Cloud',
        nav: [{ label: 'Plans', href: 'javascript:alert(1)' }],
        hidePlatformBrand: true,
      },
      defaults
    );
    expect(site.template).toBe('studio');
    expect(site.heroHeadline).toBe('Acme Cloud');
    expect(site.nav[0].href).toBe('#plans');
    expect(site.hidePlatformBrand).toBe(true);
    expect(site.published).toBe(true);
  });

  it('upgrades leftover starter copy on unpublished defaults', () => {
    const defaults = defaultResellerSiteConfig({ companyName: 'Acme Hosting', tagline: null });
    const site = normalizeResellerSiteConfig(
      {
        heroBody: 'Managed hosting with INR checkout and local engineering support.',
        nav: [
          { label: 'Plans', href: '#plans' },
          { label: 'Support', href: '#support' },
        ],
        featureCards: [
          { title: 'INR billing', body: 'Plans list registry prices. Tax follows the buyer billing country at checkout.' },
        ],
      },
      defaults
    );
    expect(site.heroBody).toBe(defaults.heroBody);
    expect(site.nav.map((item) => item.href)).toEqual(['#plans', '#how', '#support']);
    expect(site.featureCards[0].title).toBe('INR checkout');
  });
});

describe('reseller custom domains', () => {
  it('treats platform hosts as non-custom', () => {
    expect(isPlatformHostname('www.elsxglobal.com')).toBe(true);
    expect(isPlatformHostname('partner.example')).toBe(false);
  });

  it('normalizes and rejects platform hostnames', () => {
    expect(normalizeCustomDomain('https://WWW.AcmeHost.in/path')).toBe('www.acmehost.in');
    expect(assertCustomDomain('www.acmehost.in')).toBe('www.acmehost.in');
    expect(() => assertCustomDomain('www.elsxglobal.com')).toThrow(/platform/);
  });
});
