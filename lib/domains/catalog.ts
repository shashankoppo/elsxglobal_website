/**
 * Client-safe domain catalog helpers. Prices come only from the plan registry.
 */

import { getActivePlans } from '@/lib/platform/plan-registry';

export type DomainTld = {
  planId: string;
  tld: string;
  slug: string;
  pricePaise: number;
  popular: boolean;
  category: DomainCategory;
};

export type DomainCategory = 'Popular' | 'India' | 'Technology' | 'Business' | 'Community';
export const DOMAIN_CATEGORIES: DomainCategory[] = ['Popular', 'India', 'Technology', 'Business', 'Community'];

const CATEGORY_BY_TLD: Record<string, DomainCategory> = {
  '.in': 'India',
  '.io': 'Technology',
  '.ai': 'Technology',
  '.dev': 'Technology',
  '.app': 'Technology',
  '.cloud': 'Technology',
  '.tech': 'Technology',
  '.org': 'Community',
  '.info': 'Community',
};

export function listDomainTlds(): DomainTld[] {
  return getActivePlans('domains')
    .map((plan) => {
      const tld = plan.name.replace(/\s+Domain Registration$/i, '').trim().toLowerCase();
      return {
        planId: plan.id,
        tld,
        slug: plan.id.replace(/^domain-/, ''),
        pricePaise: plan.price_annual_paise,
        popular: Boolean(plan.is_popular),
        category: CATEGORY_BY_TLD[tld] || 'Business',
      };
    })
    .filter((row) => row.tld.startsWith('.'));
}

export function cleanDomainInput(raw: string): string {
  let value = raw.trim().toLowerCase();
  value = value.replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  if (value.startsWith('www.')) value = value.slice(4);
  return value;
}

export function isDomainLabel(label: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label);
}

export function tldForDomain(domain: string, catalog: DomainTld[] = listDomainTlds()): DomainTld | undefined {
  return catalog
    .filter((row) => domain.endsWith(row.tld) && domain.length > row.tld.length)
    .sort((a, b) => b.tld.length - a.tld.length)[0];
}

export const DOMAIN_SEARCH_LIMIT = 20;

/** Expand one keyword or a short list of names into catalog domains. */
export function expandDomainSearch(raw: string, catalog: DomainTld[] = listDomainTlds(), preferredTld?: string): string[] {
  const tokens = raw.split(/[\s,]+/).map(cleanDomainInput).filter(Boolean);
  if (tokens.length === 0 || catalog.length === 0) return [];
  const out: string[] = [];
  const push = (domain: string) => {
    if (!out.includes(domain) && out.length < DOMAIN_SEARCH_LIMIT) out.push(domain);
  };
  const ordered = [...catalog].sort((a, b) => Number(b.popular) - Number(a.popular));
  const preferred = catalog.find((row) => row.tld === preferredTld);

  for (const token of tokens) {
    const match = tldForDomain(token, catalog);
    const label = match ? token.slice(0, -match.tld.length) : token.split('.')[0];
    if (!isDomainLabel(label)) continue;
    const first = match || preferred || ordered[0];
    push(`${label}${first.tld}`);
    if (tokens.length === 1) {
      for (const row of ordered) push(`${label}${row.tld}`);
    }
  }
  return out;
}

export function domainCheckoutHref(planId: string, domain?: string, years = 1, renewalServiceId?: string, transferId?: string): string {
  const params = new URLSearchParams({
    plan: planId,
    billing: 'annual',
    years: String(Math.min(10, Math.max(1, Math.trunc(years) || 1))),
  });
  if (domain) params.set('domain', domain);
  if (renewalServiceId) params.set('renewal', renewalServiceId);
  if (transferId) params.set('transfer', transferId);
  return `/vaulthost/checkout/?${params.toString()}`;
}

export function daysUntil(value: string | null | undefined, now = Date.now()): number | null {
  if (!value) return null;
  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  return Math.ceil((at - now) / 86_400_000);
}
