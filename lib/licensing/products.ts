/**
 * Per-product license SKUs and feature flags.
 * Reseller panel, VaultAnalytics, and VaultVDR share the same kernel.
 */

import type { LicenseTier } from '@vaulthost/contracts';

export interface ProductLicenseTier {
  productId: string;
  tier: LicenseTier;
  seats: number;
  skuId: string;
  meterProduct: string;
  features: Record<string, boolean>;
}

const ANALYTICS_STARTER = {
  ingest: true,
  query: true,
  funnels: false,
  retention: false,
  white_label: false,
  dedicated_instance: false,
};

const DEAL_ROOM_STARTER = {
  rooms: true,
  invites: true,
  documents: true,
  nda_gate: true,
  oss_bind: false,
  white_label: false,
  dedicated_instance: false,
};

const VDR_STARTER = {
  rooms: true,
  watermark: true,
  nda_gate: true,
  download_lock: true,
  audit: true,
  white_label: false,
  dedicated_instance: false,
};

export const PRODUCT_LICENSE_TIERS: ProductLicenseTier[] = [
  {
    productId: 'analytics',
    tier: 'starter',
    seats: 5,
    skuId: 'analytics-starter',
    meterProduct: 'analytics_events',
    features: ANALYTICS_STARTER,
  },
  {
    productId: 'analytics',
    tier: 'pro',
    seats: 25,
    skuId: 'analytics-license-pro',
    meterProduct: 'analytics_events',
    features: { ...ANALYTICS_STARTER, funnels: true, retention: true, white_label: true },
  },
  {
    productId: 'analytics',
    tier: 'business',
    seats: 100,
    skuId: 'analytics-license-business',
    meterProduct: 'analytics_events',
    features: {
      ...ANALYTICS_STARTER,
      funnels: true,
      retention: true,
      white_label: true,
      dedicated_instance: true,
    },
  },
  {
    productId: 'deal_room',
    tier: 'starter',
    seats: 3,
    skuId: 'deal-room-license-starter',
    meterProduct: 'deal_room_seats',
    features: DEAL_ROOM_STARTER,
  },
  {
    productId: 'deal_room',
    tier: 'pro',
    seats: 15,
    skuId: 'deal-room-license-pro',
    meterProduct: 'deal_room_seats',
    features: { ...DEAL_ROOM_STARTER, oss_bind: true, white_label: true },
  },
  {
    productId: 'deal_room',
    tier: 'business',
    seats: 50,
    skuId: 'deal-room-license-business',
    meterProduct: 'deal_room_seats',
    features: { ...DEAL_ROOM_STARTER, oss_bind: true, white_label: true, dedicated_instance: true },
  },
  {
    productId: 'vdr',
    tier: 'starter',
    seats: 3,
    skuId: 'vdr-coneshare-starter',
    meterProduct: 'vdr_views',
    features: VDR_STARTER,
  },
  {
    productId: 'vdr',
    tier: 'pro',
    seats: 15,
    skuId: 'vdr-license-pro',
    meterProduct: 'vdr_views',
    features: { ...VDR_STARTER, white_label: true },
  },
  {
    productId: 'vdr',
    tier: 'business',
    seats: 50,
    skuId: 'vdr-license-business',
    meterProduct: 'vdr_views',
    features: { ...VDR_STARTER, white_label: true, dedicated_instance: true },
  },
];

export function productLicenseTier(productId: string, tier: string | null | undefined): ProductLicenseTier {
  const wanted = (tier || 'starter') as LicenseTier;
  return (
    PRODUCT_LICENSE_TIERS.find((row) => row.productId === productId && row.tier === wanted) ||
    PRODUCT_LICENSE_TIERS.find((row) => row.productId === productId && row.tier === 'starter') || {
      productId,
      tier: 'starter',
      seats: 1,
      skuId: `lic-${productId}-starter`,
      meterProduct: 'license',
      features: { core: true },
    }
  );
}
