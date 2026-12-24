/**
 * Admin billing tax summary from stored invoice tax and buyer-country profiles.
 * Reuses presentInvoiceTax — does not invent a second tax engine or 18% GST.
 * Missing stored tax is counted as not stored. Export 0% GST stays distinct
 * from India GST when the stored profile or country says so. Settlement stays INR.
 */

import {
  presentInvoiceTax,
  type InvoiceTaxRow,
} from '@/lib/billing/invoiceTaxPresentation';
import { TAX_PROFILES, type TaxProfileId } from '@/lib/billing/taxProfiles';

export const TAX_NOT_STORED_LABEL = 'Tax not stored';

export type AdminBillingTaxInvoice = InvoiceTaxRow & {
  id?: unknown;
  invoice_number?: unknown;
  status?: unknown;
  kind?: unknown;
  invoice_date?: unknown;
  created_at?: unknown;
  paid_at?: unknown;
  paid_date?: unknown;
  amount?: unknown;
  total?: unknown;
  total_amount?: unknown;
  tax_inr?: unknown;
  gst_amount?: unknown;
  subtotal_inr?: unknown;
  total_inr?: unknown;
  order_tax_amount?: unknown;
  order_tax_profile?: unknown;
  order_billing_country?: unknown;
  order_buyer_gstin?: unknown;
};

export type AdminBillingTaxSummary = {
  count: number;
  periodCount: number;
  indiaCount: number;
  exportCount: number;
  unknownCount: number;
  indiaTaxableInr: number;
  indiaGstInr: number;
  exportTaxableInr: number;
  exportGstInr: 0;
  unknownLabel: typeof TAX_NOT_STORED_LABEL;
  settlementCurrency: 'INR';
  indiaProfileLabel: string;
  exportProfileLabel: string;
};

const SKIP_STATUS = new Set(['void', 'cancelled', 'draft', 'unpaid']);

function storedNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function roundInr(value: number): number {
  return Math.round(value * 100) / 100;
}

function invoicePeriod(inv: AdminBillingTaxInvoice): string {
  return String(inv.paid_at || inv.paid_date || inv.invoice_date || inv.created_at || '').slice(0, 7);
}

function isCreditNote(inv: AdminBillingTaxInvoice): boolean {
  const number = String(inv.invoice_number || '');
  const total = storedNumber(inv.total_inr ?? inv.total ?? inv.total_amount);
  return String(inv.kind || '') === 'credit' || number.startsWith('CN-') || (total != null && total < 0);
}

function storedInvoiceOrOrderTax(inv: AdminBillingTaxInvoice): unknown {
  const invoiceTax = storedNumber(inv.tax_amount ?? inv.tax_inr ?? inv.gst_amount);
  if (invoiceTax != null && invoiceTax > 0) return invoiceTax;
  const orderTax = storedNumber(inv.order_tax_amount);
  if (orderTax != null && orderTax > 0) return orderTax;
  if (invoiceTax != null) return invoiceTax;
  return inv.order_tax_amount ?? inv.tax_amount ?? inv.tax_inr ?? inv.gst_amount;
}

function invoiceTaxRow(inv: AdminBillingTaxInvoice): InvoiceTaxRow {
  return {
    tax_amount: storedInvoiceOrOrderTax(inv),
    tax_profile: inv.tax_profile,
    billing_country: inv.billing_country,
    buyer_gstin: inv.buyer_gstin,
    amount: inv.subtotal_inr ?? inv.amount,
    total: inv.total_inr ?? inv.total ?? inv.total_amount,
  };
}

function orderTaxRow(inv: AdminBillingTaxInvoice): InvoiceTaxRow | null {
  const hasOrderTax =
    inv.order_tax_amount != null ||
    inv.order_tax_profile != null ||
    inv.order_billing_country != null ||
    inv.order_buyer_gstin != null;
  if (!hasOrderTax) return null;
  return {
    tax_amount: inv.order_tax_amount,
    tax_profile: inv.order_tax_profile,
    billing_country: inv.order_billing_country,
    buyer_gstin: inv.order_buyer_gstin,
  };
}

function storedTaxableInr(inv: AdminBillingTaxInvoice, taxInr: number): number | null {
  const stored = storedNumber(inv.subtotal_inr ?? inv.amount);
  if (stored != null && stored > 0) return stored;
  const total = storedNumber(inv.total_inr ?? inv.total ?? inv.total_amount);
  if (total != null && taxInr > 0 && total > taxInr) return Math.max(0, total - taxInr);
  if (total != null && taxInr === 0 && total > 0) return total;
  return stored;
}

function isExportZero(
  taxAmount: number,
  taxProfileId: TaxProfileId | null,
  billingCountry: string | null
): boolean {
  if (taxAmount !== 0) return false;
  if (taxProfileId === 'EXPORT_SERVICES') return true;
  return Boolean(billingCountry && billingCountry !== 'IN');
}

export function summarizeAdminBillingTax(
  invoices: AdminBillingTaxInvoice[],
  opts: { taxPeriod?: string } = {}
): AdminBillingTaxSummary {
  const period = String(opts.taxPeriod || '').trim();
  let periodCount = 0;
  let indiaCount = 0;
  let exportCount = 0;
  let unknownCount = 0;
  let indiaTaxableInr = 0;
  let indiaGstInr = 0;
  let exportTaxableInr = 0;

  for (const inv of invoices) {
    const status = String(inv.status || '').toLowerCase();
    if (SKIP_STATUS.has(status) || isCreditNote(inv)) continue;

    const invPeriod = invoicePeriod(inv);
    if (period && invPeriod && invPeriod !== period) continue;

    periodCount += 1;
    const presented = presentInvoiceTax(invoiceTaxRow(inv), orderTaxRow(inv));

    if (!presented.taxKnown || presented.taxAmount == null) {
      unknownCount += 1;
      continue;
    }

    const taxInr = presented.taxAmount;
    const taxable = storedTaxableInr(inv, taxInr);

    if (isExportZero(taxInr, presented.taxProfileId, presented.billingCountry)) {
      exportCount += 1;
      if (taxable != null && taxable > 0) exportTaxableInr += taxable;
      continue;
    }

    if (taxInr > 0) {
      indiaCount += 1;
      indiaGstInr += taxInr;
      if (taxable != null && taxable > 0) indiaTaxableInr += taxable;
      continue;
    }

    unknownCount += 1;
  }

  return {
    count: invoices.length,
    periodCount,
    indiaCount,
    exportCount,
    unknownCount,
    indiaTaxableInr: roundInr(indiaTaxableInr),
    indiaGstInr: roundInr(indiaGstInr),
    exportTaxableInr: roundInr(exportTaxableInr),
    exportGstInr: 0,
    unknownLabel: TAX_NOT_STORED_LABEL,
    settlementCurrency: 'INR',
    indiaProfileLabel: 'India GST from stored tax profile',
    exportProfileLabel: TAX_PROFILES.EXPORT_SERVICES.label,
  };
}
