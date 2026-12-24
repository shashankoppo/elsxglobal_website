/**
 * Usage explorer tax presentation.
 * Reuses quoteUsageInvoiceTax / presentInvoiceTax — not a second tax engine.
 * Uninvoiced meters quote from stored buyer country / profile.
 * Invoiced meters show stored usage-invoice tax. Settlement stays INR.
 */

import {
  presentInvoiceTax,
  storedBillingCountry,
  storedTaxProfileId,
} from '@/lib/billing/invoiceTaxPresentation';
import { resolveTaxProfile } from '@/lib/billing/taxProfiles';
import {
  quoteUsageInvoiceTax,
  type UsageInvoiceBuyerTax,
} from '@/lib/billing/usageInvoice';
import type { InvoiceLink } from '@/lib/usage/explorer';

export type ExplorerTaxSource =
  | 'quoted_uninvoiced'
  | 'stored_invoice'
  | 'mixed'
  | 'not_yet_stored'
  | 'none';

export type ExplorerTaxPresentation = {
  taxable_paise: number;
  tax_paise: number | null;
  tax_known: boolean;
  tax_rate_percent: number | null;
  total_with_tax_paise: number | null;
  source: ExplorerTaxSource;
  tax_line_label: string;
  note: string;
  billing_country: string | null;
  tax_profile_id: string | null;
  settlement_currency: 'INR';
  quoted_uninvoiced_tax_paise: number | null;
  stored_invoice_tax_paise: number | null;
  quoted_from_checkout_default: boolean;
};

function inrToPaise(amountInr: number): number {
  return Math.round(Number(amountInr || 0) * 100);
}

function paiseToInr(amountPaise: number): number {
  return Math.round(amountPaise) / 100;
}

function storedUsageInvoiceTaxPaise(invoices: InvoiceLink[]): {
  tax_paise: number | null;
  known: boolean;
} {
  const usageInvoices = invoices.filter((inv) => inv.usage_invoice);
  if (!usageInvoices.length) return { tax_paise: null, known: false };

  let taxPaise = 0;
  for (const inv of usageInvoices) {
    const presented = presentInvoiceTax(inv);
    if (!presented.taxKnown || presented.taxAmount == null) {
      return { tax_paise: null, known: false };
    }
    taxPaise += inrToPaise(presented.taxAmount);
  }
  return { tax_paise: taxPaise, known: true };
}

/**
 * Uninvoiced meters: quote tax from stored buyer country / profile (writer path).
 * Invoiced meters: stored usage-invoice tax only. Never a blanket 18% on every country.
 */
export function presentUsageExplorerTax(input: {
  uninvoicedPaise: number;
  invoicedPaise: number;
  buyer?: UsageInvoiceBuyerTax;
  invoices?: InvoiceLink[];
}): ExplorerTaxPresentation {
  const uninvoiced = Math.max(0, Math.round(input.uninvoicedPaise || 0));
  const invoiced = Math.max(0, Math.round(input.invoicedPaise || 0));
  const taxable = uninvoiced + invoiced;
  const buyer = input.buyer || {};
  const invoices = input.invoices || [];
  const storedCountry = storedBillingCountry(buyer.billingCountry);
  const storedProfile = storedTaxProfileId(buyer.taxProfile);
  const quotedFromCheckoutDefault = uninvoiced > 0 && !storedCountry && !storedProfile;

  if (taxable <= 0) {
    return {
      taxable_paise: 0,
      tax_paise: 0,
      tax_known: true,
      tax_rate_percent: null,
      total_with_tax_paise: 0,
      source: 'none',
      tax_line_label: 'No metered tax',
      note: 'No stored meter amounts in this window. Settlement stays INR.',
      billing_country: storedCountry,
      tax_profile_id: storedProfile,
      settlement_currency: 'INR',
      quoted_uninvoiced_tax_paise: 0,
      stored_invoice_tax_paise: 0,
      quoted_from_checkout_default: false,
    };
  }

  const quote = uninvoiced > 0 ? quoteUsageInvoiceTax(paiseToInr(uninvoiced), buyer) : null;
  const quotedTaxPaise = quote ? inrToPaise(quote.taxInr) : 0;
  const quotedRatePercent = quote
    ? Math.round(
        resolveTaxProfile({
          billingCountry: quote.billingCountry,
          taxProfile: quote.taxProfileId,
        }).rate * 1000
      ) / 10
    : null;
  const stored = invoiced > 0 ? storedUsageInvoiceTaxPaise(invoices) : { tax_paise: 0, known: true };

  if (invoiced > 0 && !stored.known && uninvoiced <= 0) {
    return {
      taxable_paise: taxable,
      tax_paise: null,
      tax_known: false,
      tax_rate_percent: null,
      total_with_tax_paise: null,
      source: 'not_yet_stored',
      tax_line_label: 'Tax not yet stored',
      note: 'Invoiced usage is in this window, but stored usage-invoice tax is unavailable. Open the invoice for stored tax. Settlement stays INR.',
      billing_country: storedCountry,
      tax_profile_id: storedProfile,
      settlement_currency: 'INR',
      quoted_uninvoiced_tax_paise: 0,
      stored_invoice_tax_paise: null,
      quoted_from_checkout_default: false,
    };
  }

  if (uninvoiced > 0 && invoiced <= 0 && quote) {
    const defaultNote = quotedFromCheckoutDefault
      ? ' No buyer country is stored yet, so the quote uses the documented checkout default IN — the same default the usage invoice writer uses.'
      : '';
    return {
      taxable_paise: taxable,
      tax_paise: quotedTaxPaise,
      tax_known: true,
      tax_rate_percent: quotedRatePercent,
      total_with_tax_paise: taxable + quotedTaxPaise,
      source: 'quoted_uninvoiced',
      tax_line_label: `Quoted ${quote.billingCountry === 'IN' ? `GST ${quotedRatePercent}%` : `${quote.taxProfileId} ${quotedRatePercent}%`}`,
      note: `Uninvoiced usage is quoted from the stored buyer country / tax profile, matching the usage invoice writer.${defaultNote} Tax is stored when staff issue a usage invoice. Settlement stays INR.`,
      billing_country: quote.billingCountry,
      tax_profile_id: quote.taxProfileId,
      settlement_currency: 'INR',
      quoted_uninvoiced_tax_paise: quotedTaxPaise,
      stored_invoice_tax_paise: 0,
      quoted_from_checkout_default: quotedFromCheckoutDefault,
    };
  }

  if (uninvoiced <= 0 && invoiced > 0 && stored.known && stored.tax_paise != null) {
    return {
      taxable_paise: taxable,
      tax_paise: stored.tax_paise,
      tax_known: true,
      tax_rate_percent: null,
      total_with_tax_paise: taxable + stored.tax_paise,
      source: 'stored_invoice',
      tax_line_label: 'Stored invoice tax',
      note: 'Invoiced usage shows tax stored on usage invoices. Settlement stays INR.',
      billing_country: storedCountry,
      tax_profile_id: storedProfile,
      settlement_currency: 'INR',
      quoted_uninvoiced_tax_paise: 0,
      stored_invoice_tax_paise: stored.tax_paise,
      quoted_from_checkout_default: false,
    };
  }

  const mixedKnown = stored.known && stored.tax_paise != null && quote;
  const mixedTax = mixedKnown ? quotedTaxPaise + (stored.tax_paise || 0) : quotedTaxPaise;
  return {
    taxable_paise: taxable,
    tax_paise: mixedKnown ? mixedTax : quotedTaxPaise,
    tax_known: Boolean(quote),
    tax_rate_percent: quotedRatePercent,
    total_with_tax_paise: mixedKnown ? taxable + mixedTax : uninvoiced + quotedTaxPaise,
    source: mixedKnown ? 'mixed' : 'quoted_uninvoiced',
    tax_line_label: mixedKnown
      ? 'Quoted uninvoiced tax + stored invoice tax'
      : `Quoted ${quote?.billingCountry === 'IN' ? `GST ${quotedRatePercent}%` : `${quote?.taxProfileId} ${quotedRatePercent}%`} on uninvoiced`,
    note: mixedKnown
      ? 'Uninvoiced usage is quoted from the stored buyer country / tax profile. Invoiced usage shows tax stored on usage invoices. Settlement stays INR.'
      : 'Uninvoiced usage is quoted from the stored buyer country / tax profile. Stored usage-invoice tax is unavailable for the invoiced rows — open those invoices. Settlement stays INR.',
    billing_country: quote?.billingCountry || storedCountry,
    tax_profile_id: quote?.taxProfileId || storedProfile,
    settlement_currency: 'INR',
    quoted_uninvoiced_tax_paise: quotedTaxPaise,
    stored_invoice_tax_paise: stored.known ? stored.tax_paise : null,
    quoted_from_checkout_default: quotedFromCheckoutDefault,
  };
}
