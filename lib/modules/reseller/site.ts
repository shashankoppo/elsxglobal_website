/**
 * Reseller public website configuration.
 * Templates change layout density. Checkout stays on VaultHost.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '@/lib/modules/errors';

export type ResellerSiteTemplate = 'console' | 'studio' | 'minimal';

export type ResellerSiteNavItem = { label: string; href: string };
export type ResellerSiteCard = { title: string; body: string };

export type ResellerSiteConfig = {
  published: boolean;
  template: ResellerSiteTemplate;
  heroHeadline: string;
  heroBody: string;
  ctaLabel: string;
  showCatalog: boolean;
  showSupport: boolean;
  hidePlatformBrand: boolean;
  nav: ResellerSiteNavItem[];
  featureCards: ResellerSiteCard[];
  footerNote: string;
};

export type ResellerSiteRecord = {
  config: ResellerSiteConfig;
  customDomain: string | null;
  domainStatus: 'none' | 'pending' | 'verified';
  domainVerifyToken: string | null;
};

const TEMPLATES = new Set<ResellerSiteTemplate>(['console', 'studio', 'minimal']);

export function defaultResellerSiteConfig(opts: {
  companyName: string;
  tagline?: string | null;
}): ResellerSiteConfig {
  return {
    published: true,
    template: 'console',
    heroHeadline: opts.companyName,
    heroBody: opts.tagline || 'Managed hosting with INR checkout and local engineering support.',
    ctaLabel: 'View plans',
    showCatalog: true,
    showSupport: true,
    hidePlatformBrand: false,
    nav: [
      { label: 'Plans', href: '#plans' },
      { label: 'Support', href: '#support' },
    ],
    featureCards: [
      { title: 'INR billing', body: 'Plans list registry prices. Tax follows the buyer billing country at checkout.' },
      { title: 'Portal access', body: 'Customers sign in to the portal after the account is created.' },
      { title: 'Human support', body: 'Support contacts on this site are the ones you publish in the brand kit.' },
    ],
    footerNote: 'Checkout and invoices stay on VaultHost. This site is the partner catalog.',
  };
}

function clip(value: unknown, max: number): string {
  return String(value || '')
    .trim()
    .slice(0, max);
}

function safeHref(raw: unknown): string {
  const href = clip(raw, 200);
  if (!href) return '#plans';
  if (href.startsWith('#') || href.startsWith('/')) return href;
  if (/^https:\/\//i.test(href)) return href;
  if (/^mailto:/i.test(href)) return href;
  return '#plans';
}

export function normalizeResellerSiteConfig(
  raw: unknown,
  defaults: ResellerSiteConfig
): ResellerSiteConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const template = TEMPLATES.has(src.template as ResellerSiteTemplate)
    ? (src.template as ResellerSiteTemplate)
    : defaults.template;
  const navRaw = Array.isArray(src.nav) ? src.nav : defaults.nav;
  const cardsRaw = Array.isArray(src.featureCards) ? src.featureCards : defaults.featureCards;
  return {
    published: src.published !== false,
    template,
    heroHeadline: clip(src.heroHeadline, 80) || defaults.heroHeadline,
    heroBody: clip(src.heroBody, 280) || defaults.heroBody,
    ctaLabel: clip(src.ctaLabel, 32) || defaults.ctaLabel,
    showCatalog: src.showCatalog !== false,
    showSupport: src.showSupport !== false,
    hidePlatformBrand: src.hidePlatformBrand === true,
    nav: navRaw
      .slice(0, 6)
      .map((item) => {
        const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return { label: clip(row.label, 24) || 'Link', href: safeHref(row.href) };
      })
      .filter((item) => item.label),
    featureCards: cardsRaw.slice(0, 6).map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      return {
        title: clip(row.title, 48) || 'Capability',
        body: clip(row.body, 180) || '',
      };
    }),
    footerNote: clip(src.footerNote, 200) || defaults.footerNote,
  };
}

export async function loadResellerSite(
  admin: SupabaseClient,
  reseller: { id: string; company_name: string; brand_tagline?: string | null }
): Promise<ResellerSiteRecord> {
  const defaults = defaultResellerSiteConfig({
    companyName: reseller.company_name,
    tagline: reseller.brand_tagline,
  });
  const { data, error } = await admin
    .from('resellers')
    .select('site_config, custom_domain, domain_status, domain_verify_token')
    .eq('id', reseller.id)
    .maybeSingle();
  if (error || !data) {
    return {
      config: defaults,
      customDomain: null,
      domainStatus: 'none',
      domainVerifyToken: null,
    };
  }
  const status = String(data.domain_status || 'none');
  return {
    config: normalizeResellerSiteConfig(data.site_config, defaults),
    customDomain: data.custom_domain ? String(data.custom_domain) : null,
    domainStatus: status === 'pending' || status === 'verified' ? status : 'none',
    domainVerifyToken: data.domain_verify_token ? String(data.domain_verify_token) : null,
  };
}

export async function saveResellerSite(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    companyName: string;
    tagline?: string | null;
    hidePlatformBrandAllowed: boolean;
    config: unknown;
  }
): Promise<ResellerSiteConfig> {
  const defaults = defaultResellerSiteConfig({
    companyName: opts.companyName,
    tagline: opts.tagline,
  });
  const config = normalizeResellerSiteConfig(opts.config, defaults);
  if (config.hidePlatformBrand && !opts.hidePlatformBrandAllowed) {
    throw new DomainError('forbidden', 'Hiding the platform brand requires a Pro or Business panel license', 403);
  }
  const { error } = await admin.from('resellers').update({ site_config: config }).eq('id', opts.resellerId);
  if (error) throw new DomainError('unavailable', 'Website settings could not be saved', 503);
  return config;
}
