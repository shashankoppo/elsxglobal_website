/**
 * Marketplace honesty copy — entitlement enablement, not software download.
 * Source of truth for portal App Store CTAs and maturity badges.
 */

import type { ListingMaturity } from '@/lib/marketplace/types';

export const MARKETPLACE_CTA = {
  idle: 'Enable module',
  busy: 'Enabling…',
  success: (slug: string) => `Enabled ${slug}`,
  failure: 'Enable failed',
  disable: 'Disable',
  disabling: 'Disabling…',
  disabled: (slug: string) => `Disabled ${slug}`,
  disableFailure: 'Disable failed',
} as const;

export const MARKETPLACE_CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'integration', label: 'Integration' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'ai', label: 'AI' },
  { id: 'backup', label: 'Backup' },
  { id: 'edge', label: 'Edge' },
  { id: 'security', label: 'Security' },
  { id: 'commerce', label: 'Commerce' },
  { id: 'devops', label: 'DevOps' },
  { id: 'other', label: 'Other' },
] as const;

export const MARKETPLACE_STOREFRONT = {
  title: 'Modules',
  subtitle:
    'Enable first-party and partner modules for your account. This grants entitlements — it does not download software packages. Separate from Queue panel stack (SSH commands on a bought VPS).',
  searchPlaceholder: 'Search modules',
} as const;

export type MaturityBadge = {
  key: ListingMaturity;
  label: string;
  tone: 'ga' | 'beta' | 'alpha' | 'roadmap';
  hint: string;
};

const MATURITY: Record<ListingMaturity, MaturityBadge> = {
  ga: {
    key: 'ga',
    label: 'GA',
    tone: 'ga',
    hint: 'Generally available — production-ready entitlement',
  },
  beta: {
    key: 'beta',
    label: 'Beta',
    tone: 'beta',
    hint: 'Beta — usable; expect changes',
  },
  alpha: {
    key: 'alpha',
    label: 'Alpha',
    tone: 'alpha',
    hint: 'Alpha — early access; limited support',
  },
  roadmap: {
    key: 'roadmap',
    label: 'Roadmap',
    tone: 'roadmap',
    hint: 'Roadmap — not enableable yet',
  },
};

export function maturityBadge(maturity: string): MaturityBadge {
  const key = maturity as ListingMaturity;
  return MATURITY[key] || MATURITY.beta;
}

/** Error strings returned to clients — never imply package download. */
export function entitlementRequiredMessage(planId: string): string {
  return `Purchase ${planId} before enabling this module.`;
}

export function enableFailedMessage(): string {
  return 'Enable failed. Try again after redeploy.';
}
