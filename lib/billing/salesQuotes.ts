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

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'rejected' | 'expired' | 'converted';

export type SalesQuoteLineInput = {
  description: string;
  quantity?: number;
  unitPaise: number;
};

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
    discountPaise?: number;
    customerEmail?: string | null;
    customerName?: string | null;
    lines?: SalesQuoteLineInput[];
  }
) {
  const plan = getPlan(input.planId);
  if (!plan || plan.is_active === false) {
    throw new Error(`Unknown or inactive plan: ${input.planId}`);
  }
  const cycle = input.billingCycle || 'monthly';
  const catalogPaise =
    cycle === 'annual' ? plan.price_annual_paise * 12 : plan.price_monthly_paise;
  const lineSubtotal = (input.lines || []).reduce((sum, line) => {
    const qty = Math.max(0, Number(line.quantity ?? 1) || 0);
    return sum + Math.round(qty * Math.round(Number(line.unitPaise) || 0));
  }, 0);
  const discountPaise = Math.max(0, Math.round(Number(input.discountPaise) || 0));
  const grossPaise =
    lineSubtotal > 0
      ? lineSubtotal
      : input.amountPaise != null
        ? Math.round(input.amountPaise)
        : catalogPaise;
  const amountPaise = Math.max(0, grossPaise - discountPaise);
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
      discount_paise: discountPaise,
      version: 1,
      customer_email: input.customerEmail || null,
      customer_name: input.customerName || null,
    })
    .select('*')
    .maybeSingle();

  if (error || !data) throw new Error(error?.message || 'Quote create failed');

  const lines =
    input.lines && input.lines.length
      ? input.lines
      : [{ description: `${plan.name} (${cycle})`, quantity: 1, unitPaise: catalogPaise }];
  try {
    await admin.from('sales_quote_lines').insert(
      lines.map((line, index) => {
        const quantity = Math.max(0, Number(line.quantity ?? 1) || 0);
        const unitPaise = Math.round(Number(line.unitPaise) || 0);
        return {
          quote_id: data.id,
          sort_order: index,
          description: String(line.description || plan.name).slice(0, 240),
          quantity,
          unit_paise: unitPaise,
          amount_paise: Math.round(quantity * unitPaise),
        };
      })
    );
  } catch {
    /* lines table exists after migration */
  }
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

export async function loadSalesQuoteBundle(admin: SupabaseClient, quoteId: string) {
  const { data: quote, error } = await admin.from('sales_quotes').select('*').eq('id', quoteId).maybeSingle();
  if (error || !quote) throw new Error('Quote not found');
  let lines: Record<string, unknown>[] = [];
  try {
    const listed = await admin
      .from('sales_quote_lines')
      .select('*')
      .eq('quote_id', quoteId)
      .order('sort_order', { ascending: true });
    lines = (listed.data || []) as Record<string, unknown>[];
  } catch {
    lines = [];
  }
  let revisions: Record<string, unknown>[] = [];
  try {
    const listed = await admin
      .from('sales_quote_revisions')
      .select('id, version, snapshot, actor_email, created_at')
      .eq('quote_id', quoteId)
      .order('version', { ascending: false });
    revisions = (listed.data || []) as Record<string, unknown>[];
  } catch {
    revisions = [];
  }
  return { quote, lines, revisions };
}

export async function snapshotSalesQuoteRevision(
  admin: SupabaseClient,
  quoteId: string,
  actorEmail?: string | null
) {
  const bundle = await loadSalesQuoteBundle(admin, quoteId);
  const version = Number((bundle.quote as { version?: number }).version || 1);
  try {
    await admin.from('sales_quote_revisions').upsert(
      {
        quote_id: quoteId,
        version,
        snapshot: bundle,
        actor_email: actorEmail || null,
      },
      { onConflict: 'quote_id,version' }
    );
  } catch {
    /* revisions table may not exist yet */
  }
  return bundle;
}

export async function editSalesQuote(
  admin: SupabaseClient,
  quoteId: string,
  input: {
    notes?: string | null;
    discountPaise?: number;
    billingCountry?: string | null;
    buyerGstin?: string | null;
    customerEmail?: string | null;
    customerName?: string | null;
    validDays?: number;
    lines?: SalesQuoteLineInput[];
    actorEmail?: string | null;
  }
) {
  const bundle = await snapshotSalesQuoteRevision(admin, quoteId, input.actorEmail);
  const quote = bundle.quote as Record<string, unknown>;
  const status = String(quote.status || '');
  if (!['draft', 'sent'].includes(status)) {
    throw new Error('Only draft or sent quotes can be edited');
  }
  const lines = input.lines && input.lines.length ? input.lines : null;
  const lineSubtotal = lines
    ? lines.reduce((sum, line) => {
        const qty = Math.max(0, Number(line.quantity ?? 1) || 0);
        return sum + Math.round(qty * Math.round(Number(line.unitPaise) || 0));
      }, 0)
    : Math.round(Number(quote.amount_paise || 0) + Number(quote.discount_paise || 0));
  const discountPaise =
    input.discountPaise != null
      ? Math.max(0, Math.round(Number(input.discountPaise) || 0))
      : Math.round(Number(quote.discount_paise || 0));
  const amountPaise = Math.max(0, lineSubtotal - discountPaise);
  const tax = quoteSalesQuoteTax(amountPaise, {
    billingCountry: input.billingCountry ?? (quote.billing_country as string | null),
    taxProfile: quote.tax_profile as string | null,
    buyerGstin: input.buyerGstin ?? (quote.buyer_gstin as string | null),
  });
  const nextVersion = Number(quote.version || 1) + 1;
  const patch: Record<string, unknown> = {
    amount_paise: tax.amountPaise,
    tax_paise: tax.taxPaise,
    total_paise: tax.totalPaise,
    billing_country: tax.billingCountry,
    tax_profile: tax.taxProfileId,
    buyer_gstin: tax.buyerGstin,
    discount_paise: discountPaise,
    version: nextVersion,
    updated_at: new Date().toISOString(),
  };
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.customerEmail !== undefined) patch.customer_email = input.customerEmail;
  if (input.customerName !== undefined) patch.customer_name = input.customerName;
  if (input.validDays != null) {
    const until = new Date();
    until.setUTCDate(until.getUTCDate() + Math.max(1, Number(input.validDays) || 14));
    patch.valid_until = until.toISOString();
  }
  const { data, error } = await admin.from('sales_quotes').update(patch).eq('id', quoteId).select('*').maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Quote edit failed');
  if (lines) {
    try {
      await admin.from('sales_quote_lines').delete().eq('quote_id', quoteId);
      await admin.from('sales_quote_lines').insert(
        lines.map((line, index) => {
          const quantity = Math.max(0, Number(line.quantity ?? 1) || 0);
          const unitPaise = Math.round(Number(line.unitPaise) || 0);
          return {
            quote_id: quoteId,
            sort_order: index,
            description: String(line.description || 'Line').slice(0, 240),
            quantity,
            unit_paise: unitPaise,
            amount_paise: Math.round(quantity * unitPaise),
          };
        })
      );
    } catch {
      /* optional until migration */
    }
  }
  await snapshotSalesQuoteRevision(admin, quoteId, input.actorEmail);
  return data;
}

export function quoteDocumentLines(bundle: {
  quote: Record<string, unknown>;
  lines: Record<string, unknown>[];
}): string[] {
  const quote = bundle.quote;
  const inr = (paise: unknown) => `INR ${(Math.round(Number(paise || 0)) / 100).toFixed(2)}`;
  const rows = [
    `Quote ${String(quote.quote_number || '')}  v${String(quote.version || 1)}`,
    `Status: ${String(quote.status || '')}`,
    `Customer: ${String(quote.customer_name || quote.customer_email || quote.user_id || '—')}`,
    `Plan: ${String(quote.plan_id || '')} · ${String(quote.billing_cycle || 'monthly')}`,
    `Valid until: ${quote.valid_until ? String(quote.valid_until).slice(0, 10) : '—'}`,
    '',
    'Line items:',
  ];
  if (bundle.lines.length) {
    for (const line of bundle.lines) {
      rows.push(
        `- ${String(line.description || '')}  x${String(line.quantity || 1)}  ${inr(line.amount_paise)}`
      );
    }
  } else {
    rows.push(`- ${String(quote.plan_id || 'Plan')}  ${inr(quote.amount_paise)}`);
  }
  rows.push('');
  rows.push(`Discount: ${inr(quote.discount_paise)}`);
  rows.push(`Taxable: ${inr(quote.amount_paise)}`);
  rows.push(`Tax (${String(quote.tax_profile || '')} ${String(quote.billing_country || '')}): ${inr(quote.tax_paise)}`);
  rows.push(`Total payable: ${inr(quote.total_paise)}`);
  if (quote.notes) rows.push(`Notes: ${String(quote.notes)}`);
  rows.push('Settlement stays INR. Checkout uses the registry plan id on this quote.');
  return rows;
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
