/**
 * Lead → quote → checkout bridge. Quotes are staff-authored; customer converts via checkout.
 *
 * Tax reuses checkout tax profiles. Settlement stays INR. Foreign VAT remittance is not shipped.
 * Missing billing country uses the documented checkout default: IN.
 * Non-IN buyer countries resolve to destination VAT/GST/sales tax.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  CHECKOUT_DEFAULT_COUNTRY,
  presentCheckoutTax,
} from '@/lib/billing/checkoutTaxPresentation';
import { storedBillingCountry, storedTaxProfileId } from '@/lib/billing/invoiceTaxPresentation';
import { resolveTaxProfile, taxAmountForProfile, type TaxProfileId } from '@/lib/billing/taxProfiles';
import { loadUsageInvoiceBuyerTax } from '@/lib/billing/usageInvoice';
import { getPlan } from '@/lib/platform/plan-registry';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'converted';

/** Checkout schema default when the quote / last order has no billing country. */
export const SALES_QUOTE_DEFAULT_COUNTRY = CHECKOUT_DEFAULT_COUNTRY;

export type SalesQuoteBuyerTax = {
  billingCountry?: string | null;
  taxProfile?: string | null;
  buyerGstin?: string | null;
};

export type SalesQuoteTaxQuote = {
  amountPaise: number;
  taxPaise: number;
  totalPaise: number;
  billingCountry: string;
  taxProfileId: TaxProfileId;
  buyerGstin: string | null;
  settlementCurrency: 'INR';
  invoiceNote: string;
  taxLineLabel: string;
};

function quoteNumber(): string {
  return `Q-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/**
 * Quote sales-quote tax from buyer country / stored tax profile.
 * Non-IN countries use destination tax even if an older row defaulted tax_profile to IN_B2C.
 */
export function quoteSalesQuoteTax(
  amountPaise: number,
  buyer: SalesQuoteBuyerTax = {}
): SalesQuoteTaxQuote {
  const storedCountry = storedBillingCountry(buyer.billingCountry);
  const storedProfile = storedTaxProfileId(buyer.taxProfile);
  const buyerGstin = String(buyer.buyerGstin || '').trim();
  const taxablePaise = Math.max(0, Math.round(Number(amountPaise) || 0));

  const presentation = presentCheckoutTax({
    billingCountry: storedCountry || SALES_QUOTE_DEFAULT_COUNTRY,
    buyerGstin,
    taxProfile: storedCountry && storedCountry !== 'IN' ? null : storedProfile,
  });

  if (presentation.gstinError) {
    throw new Error(presentation.gstinError);
  }

  const profile = resolveTaxProfile({
    billingCountry: presentation.billingCountry,
    billingRegion: presentation.billingRegion,
    gstin: buyerGstin,
    taxProfile: presentation.taxProfileId,
  });
  const amountInr = taxablePaise / 100;
  const taxInr = taxAmountForProfile(amountInr, profile);
  const taxPaise = Math.round(taxInr * 100);

  return {
    amountPaise: taxablePaise,
    taxPaise,
    totalPaise: taxablePaise + taxPaise,
    billingCountry: presentation.billingCountry,
    taxProfileId: presentation.taxProfileId,
    buyerGstin: buyerGstin || null,
    settlementCurrency: 'INR',
    invoiceNote: presentation.invoiceNote,
    taxLineLabel: presentation.taxLineLabel,
  };
}

async function resolveSalesQuoteBuyerTax(
  admin: SupabaseClient,
  input: SalesQuoteBuyerTax & { userId?: string | null }
): Promise<SalesQuoteBuyerTax> {
  const billingCountry = storedBillingCountry(input.billingCountry);
  const taxProfile = storedTaxProfileId(input.taxProfile);
  const buyerGstin = String(input.buyerGstin || '').trim() || null;
  if (billingCountry || taxProfile || buyerGstin) {
    return { billingCountry, taxProfile, buyerGstin };
  }
  if (input.userId) {
    return loadUsageInvoiceBuyerTax(admin, input.userId);
  }
  return {};
}

export async function createSalesQuote(
  admin: SupabaseClient,
  input: {
    leadId?: string | null;
    userId?: string | null;
    orgId?: string | null;
    planId: string;
    billingCycle?: 'monthly' | 'annual';
    amountPaise?: number;
    notes?: string;
    validDays?: number;
    createdBy?: string | null;
    status?: QuoteStatus;
    billingCountry?: string | null;
    taxProfile?: string | null;
    buyerGstin?: string | null;
  }
) {
  const plan = getPlan(input.planId);
  if (!plan || plan.is_active === false) {
    throw new Error(`Unknown or inactive plan: ${input.planId}`);
  }
  const cycle = input.billingCycle || 'monthly';
  const amountPaise =
    input.amountPaise != null
      ? Math.round(input.amountPaise)
      : cycle === 'annual'
        ? plan.price_annual_paise * 12
        : plan.price_monthly_paise;
  const buyer = await resolveSalesQuoteBuyerTax(admin, {
    userId: input.userId,
    billingCountry: input.billingCountry,
    taxProfile: input.taxProfile,
    buyerGstin: input.buyerGstin,
  });
  const tax = quoteSalesQuoteTax(amountPaise, buyer);
  const validUntil = new Date();
  validUntil.setUTCDate(validUntil.getUTCDate() + (input.validDays ?? 14));

  const { data, error } = await admin
    .from('sales_quotes')
    .insert({
      quote_number: quoteNumber(),
      lead_id: input.leadId || null,
      user_id: input.userId || null,
      org_id: input.orgId || null,
      status: input.status || 'draft',
      plan_id: input.planId,
      billing_cycle: cycle,
      amount_paise: tax.amountPaise,
      tax_paise: tax.taxPaise,
      total_paise: tax.totalPaise,
      currency: tax.settlementCurrency,
      billing_country: tax.billingCountry,
      tax_profile: tax.taxProfileId,
      buyer_gstin: tax.buyerGstin,
      valid_until: validUntil.toISOString(),
      notes: input.notes || null,
      created_by: input.createdBy || null,
    })
    .select('*')
    .maybeSingle();

  if (error || !data) throw new Error(error?.message || 'Quote create failed');
  return data;
}

export async function updateSalesQuoteStatus(
  admin: SupabaseClient,
  quoteId: string,
  status: QuoteStatus,
  extras?: { checkoutOrderId?: string }
) {
  if (status === 'converted' && !extras?.checkoutOrderId) {
    const { data: existing } = await admin
      .from('sales_quotes')
      .select('id, checkout_order_id, status')
      .eq('id', quoteId)
      .maybeSingle();
    if (!existing?.checkout_order_id) {
      throw new Error('Converted requires a paid checkout order');
    }
  }
  const payload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (extras?.checkoutOrderId) payload.checkout_order_id = extras.checkoutOrderId;
  const { data, error } = await admin
    .from('sales_quotes')
    .update(payload)
    .eq('id', quoteId)
    .select('*')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Quote update failed');
  return data;
}

export function quoteCheckoutHref(quote: {
  plan_id?: string | null;
  billing_cycle?: string | null;
  id?: string | null;
}): string {
  const plan = encodeURIComponent(String(quote.plan_id || ''));
  const billing = encodeURIComponent(String(quote.billing_cycle || 'monthly'));
  const qid = encodeURIComponent(String(quote.id || ''));
  return `/vaulthost/checkout?plan=${plan}&billing=${billing}&quote=${qid}`;
}
