/**
 * VaultHost checkout tax presentation.
 * Reuses taxProfiles — does not invent a second tax engine.
 * Books stay INR. Charge currency follows the buyer country.
 * Automated foreign remittance is not shipped.
 *
 * Missing billing country uses the checkout schema default: IN.
 * Non-IN buyer countries resolve to destination VAT/GST/sales tax.
 */

import { calculateCheckoutTotals, type CanonicalBillingCycle } from '@/lib/billing/pricingMath';
import {
  destinationRegionError,
  normalizeCountry,
  resolveTaxProfile,
  type TaxProfileId,
} from '@/lib/billing/taxProfiles';
import { chargeCurrencyForCountry } from '@/lib/billing/countryTaxRegistry';
import { getPlan, validatePlanForOrder } from '@/lib/platform/plan-registry';

/** Checkout schema default when billing_country is omitted. */
export const CHECKOUT_DEFAULT_COUNTRY = 'IN';

export const CHECKOUT_B2B_GSTIN_ERROR = 'GSTIN is required for India B2B tax profile.';

export type CheckoutTaxInput = {
  billingCountry?: string | null;
  billingRegion?: string | null;
  buyerGstin?: string | null;
  taxProfile?: string | null;
};

export type CheckoutTaxPresentation = {
  billingCountry: string;
  billingRegion: string | null;
  taxProfileId: TaxProfileId;
  taxRate: number;
  label: string;
  taxLineLabel: string;
  invoiceNote: string;
  requiresGstin: boolean;
  gstinError: string | null;
  regionError: string | null;
  settlementCurrency: 'INR';
  chargeCurrency: string;
};

export type CheckoutRegistryTaxQuote = CheckoutTaxPresentation & {
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  listPricePaise: number;
  subtotalInr: number;
  taxInr: number;
  payableTotalInr: number;
};

function requestedProfileForCheckout(input: CheckoutTaxInput, billingCountry: string, gstin: string): string | null {
  const explicit = String(input.taxProfile || '').trim();
  if (explicit) return explicit;
  // A GSTIN typed on an India checkout is a B2B request — fail closed if incomplete.
  if (billingCountry === 'IN' && gstin) return 'IN_B2B';
  return null;
}

export function presentCheckoutTax(input: CheckoutTaxInput = {}): CheckoutTaxPresentation {
  const rawCountry = String(input.billingCountry || '').trim();
  const billingCountry = normalizeCountry(rawCountry || CHECKOUT_DEFAULT_COUNTRY);
  const billingRegion = String(input.billingRegion || '').trim().toUpperCase() || null;
  const buyerGstin = String(input.buyerGstin || '').trim();
  const profile = resolveTaxProfile({
    billingCountry,
    billingRegion,
    gstin: buyerGstin,
    taxProfile: requestedProfileForCheckout(input, billingCountry, buyerGstin),
  });

  const gstinError =
    profile.requiresGstin && buyerGstin.length < 15 ? CHECKOUT_B2B_GSTIN_ERROR : null;
  const regionError = destinationRegionError(billingCountry, billingRegion);

  return {
    billingCountry,
    billingRegion,
    taxProfileId: profile.id,
    taxRate: profile.rate,
    label: profile.label,
    taxLineLabel: profile.rate > 0 ? `${profile.label}` : profile.label,
    invoiceNote: profile.invoiceNote,
    requiresGstin: profile.requiresGstin,
    gstinError,
    regionError,
    settlementCurrency: 'INR',
    chargeCurrency: chargeCurrencyForCountry(billingCountry),
  };
}

export function quoteCheckoutRegistryTax(input: {
  planId: string;
  billingCycle?: 'monthly' | 'annual';
  billingCountry?: string | null;
  billingRegion?: string | null;
  buyerGstin?: string | null;
  taxProfile?: string | null;
}): CheckoutRegistryTaxQuote {
  const billingCycle = input.billingCycle === 'annual' ? 'annual' : 'monthly';
  const planCheck = validatePlanForOrder(input.planId, billingCycle);
  if (!planCheck.valid) {
    throw new Error(planCheck.error || 'Invalid plan for checkout');
  }
  const plan = getPlan(input.planId);
  if (!plan) throw new Error(`Plan ${input.planId} not found`);

  const monthlyPaise = Number(plan.price_monthly_paise || 0);
  const listPricePaise =
    billingCycle === 'annual'
      ? Number(plan.price_annual_paise || 0) || monthlyPaise * 12
      : monthlyPaise;
  if (!monthlyPaise || monthlyPaise <= 0 || !listPricePaise || listPricePaise <= 0) {
    throw new Error('Plan is not available for purchase');
  }

  const presentation = presentCheckoutTax({
    billingCountry: input.billingCountry,
    billingRegion: input.billingRegion,
    buyerGstin: input.buyerGstin,
    taxProfile: input.taxProfile,
  });

  const cycle: CanonicalBillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
  const math = calculateCheckoutTotals({
    baseMonthly: monthlyPaise / 100,
    billingCycle: cycle,
    includeGst: true,
    taxRate: presentation.taxRate,
  });

  return {
    ...presentation,
    planId: plan.id,
    planName: plan.name,
    billingCycle,
    listPricePaise,
    subtotalInr: math.subtotalBeforeCoupon,
    taxInr: math.taxAmount,
    payableTotalInr: math.payableTotal,
  };
}
