/**
 * Size-based license tiers and feature flags.
 * Reseller panel is the first product wired to this kernel.
 */

import type { LicenseTier } from '@vaulthost/contracts';

export type LicenseFeature =
  | 'console'
  | 'customers'
  | 'orders'
  | 'catalog'
  | 'storefront'
  | 'ledger'
  | 'api_keys'
  | 'webhooks'
  | 'white_label'
  | 'custom_domain'
  | 'hide_platform_brand'
  | 'modules'
  | 'dedicated_instance';

export interface LicenseTierDefinition {
  tier: LicenseTier;
  seats: number;
  maxCustomers: number;
  maxApiKeys: number;
  features: Record<LicenseFeature, boolean>;
  skuId: string;
}

const STARTER_FEATURES: Record<LicenseFeature, boolean> = {
  console: true,
  customers: true,
  orders: true,
  catalog: true,
  storefront: true,
  ledger: true,
  api_keys: true,
  webhooks: false,
  white_label: true,
  custom_domain: false,
  hide_platform_brand: false,
  modules: false,
  dedicated_instance: false,
};

const PRO_FEATURES: Record<LicenseFeature, boolean> = {
  ...STARTER_FEATURES,
  webhooks: true,
  custom_domain: true,
  hide_platform_brand: true,
  modules: true,
};

const BUSINESS_FEATURES: Record<LicenseFeature, boolean> = {
  ...PRO_FEATURES,
  dedicated_instance: true,
};

export const RESELLER_PANEL_TIERS: Record<LicenseTier, LicenseTierDefinition> = {
  starter: {
    tier: 'starter',
    seats: 2,
    maxCustomers: 25,
    maxApiKeys: 2,
    features: STARTER_FEATURES,
    skuId: 'reseller-panel-license-starter',
  },
  standard: {
    tier: 'standard',
    seats: 5,
    maxCustomers: 75,
    maxApiKeys: 5,
    features: PRO_FEATURES,
    skuId: 'reseller-panel-license-pro',
  },
  pro: {
    tier: 'pro',
    seats: 10,
    maxCustomers: 250,
    maxApiKeys: 10,
    features: PRO_FEATURES,
    skuId: 'reseller-panel-license-pro',
  },
  business: {
    tier: 'business',
    seats: 25,
    maxCustomers: 1000,
    maxApiKeys: 25,
    features: BUSINESS_FEATURES,
    skuId: 'reseller-panel-license-business',
  },
  enterprise: {
    tier: 'enterprise',
    seats: 100,
    maxCustomers: 10000,
    maxApiKeys: 50,
    features: BUSINESS_FEATURES,
    skuId: 'reseller-panel-license-business',
  },
};

export function resellerPanelTier(tier: string | null | undefined): LicenseTierDefinition {
  const key = (tier || 'starter') as LicenseTier;
  return RESELLER_PANEL_TIERS[key] ?? RESELLER_PANEL_TIERS.starter;
}

export function licenseHasFeature(
  flags: Record<string, boolean> | null | undefined,
  feature: LicenseFeature
): boolean {
  if (!flags) return false;
  return flags[feature] === true;
}
