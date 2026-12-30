/**
 * Meter → supplemental invoice — closes usage_records → hosting_invoices loop.
 * Does not invent Razorpay charges; creates invoice rows for staff collection / payment links.
 *
 * Tax reuses checkout tax profiles. Settlement stays INR. Foreign VAT remittance is not shipped.
 * Missing billing country uses the documented checkout default: IN.
 * Non-IN buyer countries resolve to destination VAT/GST/sales tax.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CHECKOUT_DEFAULT_COUNTRY,
  presentCheckoutTax,
} from '@/lib/billing/checkoutTaxPresentation';
import { storedBillingCountry, storedTaxProfileId } from '@/lib/billing/invoiceTaxPresentation';
import { resolveTaxProfile, taxAmountForProfile, type TaxProfileId } from '@/lib/billing/taxProfiles';

/** Checkout schema default when the last order / invoice has no billing country. */
export const USAGE_INVOICE_DEFAULT_COUNTRY = CHECKOUT_DEFAULT_COUNTRY;

export type UsageInvoiceResult = {
  invoiceIds: string[];
  recordsInvoiced: number;
  totalPaise: number;
  users: number;
};

export type UsageInvoiceBuyerTax = {
  billingCountry?: string | null;
  taxProfile?: string | null;
  buyerGstin?: string | null;
};

export type UsageInvoiceTaxQuote = {
  amountInr: number;
  taxInr: number;
  totalInr: number;
  billingCountry: string;
  taxProfileId: TaxProfileId;
  buyerGstin: string | null;
  settlementCurrency: 'INR';
  invoiceNote: string;
};

type UsageRow = {
  id: string;
  user_id: string;
  product_type: string;
  amount_paise: number;
  quantity: number;
  unit: string;
  billing_period_start: string;
  billing_period_end: string;
};

export type StoredBuyerTaxRow = {
  billing_country?: string | null;
  tax_profile?: string | null;
  buyer_gstin?: string | null;
};

/**
 * Quote usage-invoice tax from buyer country / stored tax profile.
 * Non-IN countries use destination tax even if an older row defaulted tax_profile to IN_B2C.
 */
export function quoteUsageInvoiceTax(
  amountInr: number,
  buyer: UsageInvoiceBuyerTax = {}
): UsageInvoiceTaxQuote {
  const storedCountry = storedBillingCountry(buyer.billingCountry);
  const storedProfile = storedTaxProfileId(buyer.taxProfile);
  const buyerGstin = String(buyer.buyerGstin || '').trim();

  const presentation = presentCheckoutTax({
    billingCountry: storedCountry || USAGE_INVOICE_DEFAULT_COUNTRY,
    buyerGstin,
    taxProfile:
      storedCountry && storedCountry !== 'IN'
        ? null
        : storedProfile,
  });

  const profile = resolveTaxProfile({
    billingCountry: presentation.billingCountry,
    billingRegion: presentation.billingRegion,
    gstin: buyerGstin,
    taxProfile: presentation.taxProfileId,
  });
  const taxable = Math.max(0, Number(amountInr) || 0);
  const taxInr = taxAmountForProfile(taxable, profile);
  const totalInr = Math.round((taxable + taxInr) * 100) / 100;

  return {
    amountInr: taxable,
    taxInr,
    totalInr,
    billingCountry: presentation.billingCountry,
    taxProfileId: presentation.taxProfileId,
    buyerGstin: buyerGstin || null,
    settlementCurrency: 'INR',
    invoiceNote: presentation.invoiceNote,
  };
}

/**
 * Subscription.amount is the GST-inclusive period price copied from order.total.
 * Reverse the stored tax profile so a renewal invoice does not tax that total again.
 */
export function quoteInclusivePeriodTax(
  inclusiveTotalInr: number,
  buyer: UsageInvoiceBuyerTax = {}
): UsageInvoiceTaxQuote {
  const totalInr = Math.max(0, Math.round((Number(inclusiveTotalInr) || 0) * 100) / 100);
  const probe = quoteUsageInvoiceTax(0, buyer);
  const profile = resolveTaxProfile({
    billingCountry: probe.billingCountry,
    gstin: probe.buyerGstin || undefined,
    taxProfile: probe.taxProfileId,
  });
  if (profile.rate <= 0 || totalInr <= 0) {
    return { ...probe, amountInr: totalInr, taxInr: 0, totalInr };
  }

  const guess = Math.round((totalInr / (1 + profile.rate)) * 100) / 100;
  for (let cents = -200; cents <= 200; cents += 1) {
    const taxable = Math.max(0, Math.round((guess + cents / 100) * 100) / 100);
    const taxInr = taxAmountForProfile(taxable, profile);
    const reconstructed = Math.round((taxable + taxInr) * 100) / 100;
    if (reconstructed === totalInr) {
      return { ...probe, amountInr: taxable, taxInr, totalInr };
    }
  }

  const taxInr = Math.max(0, Math.round((totalInr - guess) * 100) / 100);
  return { ...probe, amountInr: Math.round((totalInr - taxInr) * 100) / 100, taxInr, totalInr };
}

function buyerTaxFromStoredRow(row: StoredBuyerTaxRow | null | undefined): UsageInvoiceBuyerTax | null {
  if (!row) return null;
  const billingCountry = storedBillingCountry(row.billing_country);
  const taxProfile = storedTaxProfileId(row.tax_profile);
  const buyerGstin = String(row.buyer_gstin || '').trim() || null;
  if (!billingCountry && !taxProfile && !buyerGstin) return null;
  return { billingCountry, taxProfile, buyerGstin };
}

/**
 * Same pick order as the usage invoice writer: last order, then last invoice.
 * Missing country/profile stays empty so quoteUsageInvoiceTax can apply the checkout default.
 */
export function resolveUsageInvoiceBuyerTax(
  order: StoredBuyerTaxRow | null | undefined,
  invoice: StoredBuyerTaxRow | null | undefined
): UsageInvoiceBuyerTax {
  const fromOrder = buyerTaxFromStoredRow(order);
  if (fromOrder?.billingCountry || fromOrder?.taxProfile) return fromOrder;
  return buyerTaxFromStoredRow(invoice) || {};
}

/**
 * Buyer tax lives on the last hosting_order, then the last hosting_invoice.
 * Account profile country is free text and is not a tax profile.
 */
export async function loadUsageInvoiceBuyerTax(
  admin: SupabaseClient,
  userId: string
): Promise<UsageInvoiceBuyerTax> {
  const { data: order } = await admin
    .from('hosting_orders')
    .select('billing_country, tax_profile, buyer_gstin')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const fromOrder = resolveUsageInvoiceBuyerTax(order as StoredBuyerTaxRow | null, null);
  if (fromOrder.billingCountry || fromOrder.taxProfile) return fromOrder;

  const { data: invoice } = await admin
    .from('hosting_invoices')
    .select('billing_country, tax_profile, buyer_gstin')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return resolveUsageInvoiceBuyerTax(null, invoice as StoredBuyerTaxRow | null);
}

/**
 * Aggregate uninvoiced usage_records by user and write hosting_invoices (status: issued).
 * Marks matching usage rows invoiced=true. Idempotent per batch of ids.
 */
export async function invoiceUnbilledUsage(
  admin: SupabaseClient,
  opts?: { limit?: number; dryRun?: boolean }
): Promise<UsageInvoiceResult> {
  const limit = Math.min(Math.max(opts?.limit || 500, 1), 2000);
  const { data: rows, error } = await admin
    .from('usage_records')
    .select(
      'id, user_id, product_type, amount_paise, quantity, unit, billing_period_start, billing_period_end'
    )
    .eq('invoiced', false)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error(error.message || 'usage_records query failed');
  }

  const list = (rows || []) as UsageRow[];
  if (!list.length) {
    return { invoiceIds: [], recordsInvoiced: 0, totalPaise: 0, users: 0 };
  }

  const byUser = new Map<string, UsageRow[]>();
  for (const row of list) {
    const arr = byUser.get(row.user_id) || [];
    arr.push(row);
    byUser.set(row.user_id, arr);
  }

  if (opts?.dryRun) {
    const totalPaise = list.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
    return {
      invoiceIds: [],
      recordsInvoiced: list.length,
      totalPaise,
      users: byUser.size,
    };
  }

  const invoiceIds: string[] = [];
  let totalPaise = 0;
  let recordsInvoiced = 0;

  for (const [userId, userRows] of byUser) {
    const amountPaise = userRows.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
    if (amountPaise <= 0) continue;
    totalPaise += amountPaise;
    const amountInr = Math.round((amountPaise / 100) * 100) / 100;
    const buyer = await loadUsageInvoiceBuyerTax(admin, userId);
    const quote = quoteUsageInvoiceTax(amountInr, buyer);
    const { allocateInvoiceNumber } = await import('@/lib/billing/invoiceSeries');
    const invoiceNumber = await allocateInvoiceNumber(admin, 'VH-USAGE');

    const productSummary = Array.from(new Set(userRows.map((r) => r.product_type))).join(', ');
    const { data: inv, error: invErr } = await admin
      .from('hosting_invoices')
      .insert({
        user_id: userId,
        invoice_number: invoiceNumber,
        status: 'pending',
        amount: quote.amountInr,
        tax_amount: quote.taxInr,
        total: quote.totalInr,
        currency: quote.settlementCurrency,
        billing_country: quote.billingCountry,
        tax_profile: quote.taxProfileId,
        buyer_gstin: quote.buyerGstin,
        // payment_method doubles as source tag when no gateway charge yet
        payment_method: `usage_meter:${productSummary.slice(0, 80)}`,
        due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select('id')
      .maybeSingle();

    if (invErr || !inv?.id) {
      // Soft-fail per user so one schema mismatch does not abort the batch
      continue;
    }
    invoiceIds.push(String(inv.id));
    const { announceInvoiceOpened } = await import('@/lib/billing/lifecycleNotify');
    await announceInvoiceOpened(admin, {
      userId,
      invoiceId: String(inv.id),
      planName: productSummary || 'Usage',
    }).catch(() => undefined);

    const ids = userRows.map((r) => r.id);
    await admin.from('usage_records').update({ invoiced: true }).in('id', ids);
    recordsInvoiced += ids.length;

    try {
      const { collectPendingInvoice } = await import('@/lib/billing/collectInvoice');
      await collectPendingInvoice(admin, {
        id: String(inv.id),
        user_id: userId,
        total: quote.totalInr,
      });
    } catch (collectErr) {
      console.warn('[usageInvoice] collect failed', collectErr instanceof Error ? collectErr.message : collectErr);
    }
  }

  return {
    invoiceIds,
    recordsInvoiced,
    totalPaise,
    users: byUser.size,
  };
}
