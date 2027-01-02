/**
 * Meter unit-price SSOT — registry-driven paise rates (A-03).
 * Prefer plan-registry paid starters over magic placeholder numbers.
 *
 * Derivation (honest, conservative overage):
 *   workers: workers-starter monthly / (500_000 req/day * 30) → paise/request
 *   storage: storage-starter monthly / (25 GB * 730 hours) → paise/GB-hour
 *   tunnels: tunnel-starter monthly / 730 hours → paise/tunnel-hour
 */

import { getPlan } from '@/lib/platform/plan-registry';

/** Local union — avoid circular import with usageMeter. */
export type MeterRateProduct =
  | 'workers'
  | 'storage'
  | 'tunnels'
  | 'containers'
  | 'ai_tokens'
  | 'bandwidth'
  | 'managed_db'
  | 'cdn_gb'
  | 'waf_requests'
  | 'dns_queries';

const HOURS_PER_MONTH = 730;
const WORKERS_STARTER_REQ_PER_DAY = 500_000;
const STORAGE_STARTER_GB = 25;

function safePaiseFromPlan(planId: string, fallback: number): number {
  const plan = getPlan(planId);
  const monthly = plan?.is_active ? plan.price_monthly_paise : undefined;
  if (typeof monthly === 'number' && monthly > 0) return monthly;
  return fallback;
}

function ceilPaise(n: number, min = 1): number {
  if (!Number.isFinite(n) || n <= 0) return min;
  return Math.max(min, Math.ceil(n));
}

export function resolveMeterUnitPricePaise(productType: MeterRateProduct): number {
  switch (productType) {
    case 'workers': {
      const monthly = safePaiseFromPlan('workers-starter', 49900);
      const included = WORKERS_STARTER_REQ_PER_DAY * 30;
      return ceilPaise(monthly / included, 1);
    }
    case 'storage': {
      const monthly = safePaiseFromPlan('storage-starter', 29900);
      return ceilPaise(monthly / (STORAGE_STARTER_GB * HOURS_PER_MONTH), 1);
    }
    case 'tunnels': {
      const monthly = safePaiseFromPlan('tunnel-starter', 19900);
      return ceilPaise(monthly / HOURS_PER_MONTH, 1);
    }
    case 'containers': {
      const monthly = safePaiseFromPlan('containers-starter', 99900);
      return ceilPaise(monthly / HOURS_PER_MONTH, 10);
    }
    case 'managed_db': {
      const monthly = safePaiseFromPlan('db-starter', 99900);
      return ceilPaise(monthly / HOURS_PER_MONTH, 10);
    }
    case 'ai_tokens':
      return 1;
    case 'bandwidth':
      return 5;
    case 'cdn_gb': {
      const monthly = safePaiseFromPlan('cdn-starter', 149900);
      return ceilPaise(monthly / (100 * HOURS_PER_MONTH), 1);
    }
    case 'waf_requests': {
      const monthly = safePaiseFromPlan('waf-starter', 199900);
      return ceilPaise(monthly / (1_000_000), 1);
    }
    case 'dns_queries': {
      const monthly = safePaiseFromPlan('dns-starter', 99000);
      return ceilPaise(monthly / (1_000_000), 1);
    }
    default:
      return 1;
  }
}

export const METER_RATE_CARD: Record<MeterRateProduct, number> = {
  workers: resolveMeterUnitPricePaise('workers'),
  storage: resolveMeterUnitPricePaise('storage'),
  tunnels: resolveMeterUnitPricePaise('tunnels'),
  containers: resolveMeterUnitPricePaise('containers'),
  ai_tokens: resolveMeterUnitPricePaise('ai_tokens'),
  bandwidth: resolveMeterUnitPricePaise('bandwidth'),
  managed_db: resolveMeterUnitPricePaise('managed_db'),
  cdn_gb: resolveMeterUnitPricePaise('cdn_gb'),
  waf_requests: resolveMeterUnitPricePaise('waf_requests'),
  dns_queries: resolveMeterUnitPricePaise('dns_queries'),
};
