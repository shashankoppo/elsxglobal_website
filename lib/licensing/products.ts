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
  {
    productId: 'dns',
    tier: 'starter',
    seats: 5,
    skuId: 'dns-license-starter',
    meterProduct: 'dns_queries',
    features: { zones: true, records: true, white_label: false, dedicated_instance: false },
  },
  {
    productId: 'dns',
    tier: 'pro',
    seats: 25,
    skuId: 'dns-license-pro',
    meterProduct: 'dns_queries',
    features: { zones: true, records: true, white_label: true, dedicated_instance: false },
  },
  {
    productId: 'dns',
    tier: 'business',
    seats: 100,
    skuId: 'dns-license-business',
    meterProduct: 'dns_queries',
    features: { zones: true, records: true, white_label: true, dedicated_instance: true },
  },
  {
    productId: 'storage',
    tier: 'starter',
    seats: 5,
    skuId: 'storage-license-starter',
    meterProduct: 'storage',
    features: { buckets: true, portal_io: true, white_label: false, dedicated_instance: false },
  },
  {
    productId: 'storage',
    tier: 'pro',
    seats: 25,
    skuId: 'storage-license-pro',
    meterProduct: 'storage',
    features: { buckets: true, portal_io: true, white_label: true, dedicated_instance: false },
  },
  {
    productId: 'storage',
    tier: 'business',
    seats: 100,
    skuId: 'storage-license-business',
    meterProduct: 'storage',
    features: { buckets: true, portal_io: true, white_label: true, dedicated_instance: true },
  },
  {
    productId: 'ai',
    tier: 'starter',
    seats: 3,
    skuId: 'ai-license-starter',
    meterProduct: 'ai_tokens',
    features: { keys: true, playground: true, white_label: false, dedicated_instance: false },
  },
  {
    productId: 'ai',
    tier: 'pro',
    seats: 15,
    skuId: 'ai-license-pro',
    meterProduct: 'ai_tokens',
    features: { keys: true, playground: true, streaming: true, white_label: true, dedicated_instance: false },
  },
  {
    productId: 'ai',
    tier: 'business',
    seats: 50,
    skuId: 'ai-license-business',
    meterProduct: 'ai_tokens',
    features: { keys: true, playground: true, streaming: true, white_label: true, dedicated_instance: true },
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
