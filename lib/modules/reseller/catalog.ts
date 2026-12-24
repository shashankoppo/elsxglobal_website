/**
 * Wholesale catalog view — prices from plan-registry SSOT (never hardcoded).
 */

import { getActivePlans, type PlanDefinition } from '@/lib/platform/plan-registry';

export interface ResellerCatalogItem {
  id: string;
  name: string;
  category: string;
  price_monthly_paise: number;
  price_annual_paise: number | null;
  short_description: string;
  features: string[];
  maturity: string;
}

export function getResellerCatalog(marginPercent: number): {
  margin_percent: number;
  note: string;
  plans: ResellerCatalogItem[];
} {
  const plans = getActivePlans().map((p: PlanDefinition) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price_monthly_paise: p.price_monthly_paise,
    price_annual_paise: p.price_annual_paise ?? null,
    short_description: p.short_description || '',
    features: (p.features || []).slice(0, 8),
    maturity: p.maturity || 'ga',
  }));

  return {
    margin_percent: marginPercent,
    note:
      'List prices are customer-facing INR (paise) from the plan registry. Tax on a placed order follows the buyer billing country tax profile, same as VaultHost checkout. Settlement stays INR. Your commission is margin_percent of attributed paid orders under commission_payout settlement. Staff record payouts. Automatic bank transfer is not shipped. Do not market as cheaper than hyperscalers.',
    plans,
  };
}
