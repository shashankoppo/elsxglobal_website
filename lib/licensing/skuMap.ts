/**
 * Paid module SKUs → license product/tier. Source of plan ids is plan-registry.
 */

import { getPlan } from '@/lib/platform/plan-registry';
import { PRODUCT_LICENSE_TIERS } from './products';
import { RESELLER_PANEL_TIERS } from './tiers';

export type LicenseSkuMapping = {
  skuId: string;
  productId: string;
  tier: string;
  holder: 'user' | 'reseller';
};

const SKU_MAP: Record<string, LicenseSkuMapping> = {};

for (const row of PRODUCT_LICENSE_TIERS) {
  SKU_MAP[row.skuId] = {
    skuId: row.skuId,
    productId: row.productId,
    tier: row.tier,
    holder: 'user',
  };
}

for (const row of Object.values(RESELLER_PANEL_TIERS)) {
  SKU_MAP[row.skuId] = {
    skuId: row.skuId,
    productId: 'reseller_panel',
    tier: row.tier === 'standard' ? 'pro' : row.tier,
    holder: 'reseller',
  };
}

export function mapPlanToLicenseSku(planId: string | null | undefined): LicenseSkuMapping | null {
  const id = String(planId || '').trim();
  if (!id) return null;
  if (SKU_MAP[id]) return SKU_MAP[id];
  const plan = getPlan(id);
  if (!plan) return null;
  return SKU_MAP[plan.id] || null;
}

export function skuForLicense(productId: string, tier: string): string | null {
  const product = String(productId || '').trim();
  const wanted = String(tier || '').trim().toLowerCase();
  if (!product || !wanted) return null;
  const match = Object.values(SKU_MAP).find(
    (row) => row.productId === product && String(row.tier).toLowerCase() === wanted
  );
  return match?.skuId || null;
}

export function licenseTermDays(billingCycle: string | null | undefined, termMonths?: number | null): number {
  const cycle = String(billingCycle || 'monthly').toLowerCase();
  if (cycle === 'annual') return 365;
  if (cycle === 'semi_annual') return 182;
  const months = Math.min(12, Math.max(1, Number(termMonths) || 1));
  return months * 30;
}

export const MODULE_LICENSE_SKUS = Object.freeze(Object.keys(SKU_MAP));
