/**
 * Reseller-placed order tax — reuses VaultHost checkout tax profiles.
 * Settlement stays INR. Foreign VAT remittance is not shipped.
 *
 * Missing billing country uses the same documented checkout default: IN.
 * Non-IN buyer countries resolve to destination VAT/GST/sales tax.
 */

import { presentCheckoutTax } from '@/lib/billing/checkoutTaxPresentation';
import {
  resolveTaxProfile,
  taxAmountForProfile,
  type TaxProfileId,
} from '@/lib/billing/taxProfiles';
import { DomainError } from '@/lib/modules/errors';
import { getPlan, validatePlanForOrder } from '@/lib/platform/plan-registry';

export type ResellerBuyerTaxInput = {
  billingCountry?: string | null;
  billingRegion?: string | null;
  buyerGstin?: string | null;
  taxProfile?: string | null;
};

export type ResellerBuyerTaxQuote = {
  billingCountry: string;
  taxProfileId: TaxProfileId;
  taxRate: number;
  subtotalInr: number;
  taxInr: number;
  totalInr: number;
  totalPaise: number;
  invoiceNote: string;
  requiresGstin: boolean;
};

export type ResellerOrderTaxQuote = ResellerBuyerTaxQuote & {
  planId: string;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  listPricePaise: number;
};

/** Checkout schema default when billing_country is omitted. */
export const RESELLER_CHECKOUT_DEFAULT_COUNTRY = 'IN';

export function quoteResellerBuyerTax(
  subtotalInr: number,
  input: ResellerBuyerTaxInput = {}
): ResellerBuyerTaxQuote {
  const presentation = presentCheckoutTax({
    billingCountry: input.billingCountry,
    billingRegion: input.billingRegion,
    buyerGstin: input.buyerGstin,
    taxProfile: input.taxProfile,
  });
  if (presentation.gstinError) {
    throw new DomainError('validation', presentation.gstinError, 400);
  }
  if (presentation.regionError) {
    throw new DomainError('validation', presentation.regionError, 400);
  }

  const billingCountry = presentation.billingCountry;
  const buyerGstin = String(input.buyerGstin || '').trim();
  const profile = resolveTaxProfile({
    billingCountry,
    billingRegion: input.billingRegion,
    gstin: buyerGstin,
    taxProfile: presentation.taxProfileId,
  });

  const taxable = Math.max(0, Number(subtotalInr) || 0);
  const taxInr = taxAmountForProfile(taxable, profile);
  const totalInr = Math.round((taxable + taxInr) * 100) / 100;

  return {
    billingCountry,
    taxProfileId: profile.id,
    taxRate: profile.rate,
    subtotalInr: taxable,
    taxInr,
    totalInr,
    totalPaise: Math.round(totalInr * 100),
    invoiceNote: profile.invoiceNote,
    requiresGstin: profile.requiresGstin,
  };
}

export function listPricePaiseForResellerOrder(
  planId: string,
  billingCycle: 'monthly' | 'annual'
): number {
  const planCheck = validatePlanForOrder(planId, billingCycle);
  if (!planCheck.valid) {
    throw new DomainError('validation', planCheck.error || 'Invalid plan for order', 400);
  }
  const plan = getPlan(planId);
  if (!plan) throw new DomainError('not_found', `Plan ${planId} not found`, 404);

  const pricePaise =
    billingCycle === 'annual'
      ? Number(plan.price_annual_paise || 0) || plan.price_monthly_paise * 12
      : plan.price_monthly_paise;
  if (!pricePaise || pricePaise <= 0) {
    throw new DomainError('validation', 'Plan is not available for purchase', 400);
  }
  return pricePaise;
}

export function quoteResellerOrderTax(input: {
  planId: string;
  billingCycle?: 'monthly' | 'annual';
  billingCountry?: string | null;
  billingRegion?: string | null;
  buyerGstin?: string | null;
  taxProfile?: string | null;
}): ResellerOrderTaxQuote {
  const billingCycle = input.billingCycle === 'annual' ? 'annual' : 'monthly';
  const plan = getPlan(input.planId);
  if (!plan) throw new DomainError('not_found', `Plan ${input.planId} not found`, 404);

  const listPricePaise = listPricePaiseForResellerOrder(input.planId, billingCycle);
  const tax = quoteResellerBuyerTax(listPricePaise / 100, {
    billingCountry: input.billingCountry,
    billingRegion: input.billingRegion,
    buyerGstin: input.buyerGstin,
    taxProfile: input.taxProfile,
  });

  return {
    ...tax,
    planId: plan.id,
    planName: plan.name,
    billingCycle,
    listPricePaise,
  };
}
