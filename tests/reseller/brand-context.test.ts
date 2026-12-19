import { describe, expect, it } from 'vitest';
import {
  PLATFORM_PORTAL_BRAND,
  brandFromResellerRow,
} from '@/lib/reseller/brandContext';
import { CONTACT } from '@/lib/contact';

describe('portal brand context', () => {
  it('platform default uses CONTACT brand + support email', () => {
    expect(PLATFORM_PORTAL_BRAND.source).toBe('platform');
    expect(PLATFORM_PORTAL_BRAND.display_name).toBe(CONTACT.company.brand);
    expect(PLATFORM_PORTAL_BRAND.support_email).toBe(CONTACT.email.support);
    expect(PLATFORM_PORTAL_BRAND.logo_url).toBeNull();
  });

  it('maps reseller kit with https logo and #RRGGBB color', () => {
    const brand = brandFromResellerRow({
      id: 'r1',
      company_name: 'Acme Hosting',
      brand_logo_url: 'https://cdn.example.com/logo.png',
      brand_support_email: 'help@acme.example',
      brand_primary_color: '#1A73E8',
      brand_tagline: 'Your cloud, our stack',
      brand_website_url: 'https://acme.example',
    });
    expect(brand.source).toBe('reseller_customer');
    expect(brand.display_name).toBe('Acme Hosting');
    expect(brand.logo_url).toBe('https://cdn.example.com/logo.png');
    expect(brand.primary_color).toBe('#1A73E8');
    expect(brand.support_email).toBe('help@acme.example');
  });

  it('rejects non-https logo and invalid color', () => {
    const brand = brandFromResellerRow({
      id: 'r2',
      company_name: 'Bad Kit',
      brand_logo_url: 'http://insecure.example/logo.png',
      brand_support_email: null,
      brand_primary_color: 'blue',
      brand_tagline: null,
      brand_website_url: 'ftp://nope',
    });
    expect(brand.logo_url).toBeNull();
    expect(brand.primary_color).toBeNull();
    expect(brand.website_url).toBeNull();
    expect(brand.support_email).toBe(CONTACT.email.support);
  });
});
