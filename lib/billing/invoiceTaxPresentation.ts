/**
 * Portal/admin invoice tax presentation.
 * Reuses taxProfiles — does not invent a second tax engine.
 * Settlement stays INR. Missing tax is shown as unavailable.
 * A stored 0 is treated as export 0% only when the stored profile or country says so.
 */

import {
  lookupTaxProfile,
  resolveTaxProfile,
  TAX_PROFILES,
  type TaxProfile,
  type TaxProfileId,
} from '@/lib/billing/taxProfiles';

const ISO2 = /^[A-Z]{2}$/;

export type InvoiceTaxRow = Record<string, unknown>;

export type InvoiceTaxPresentation = {
  taxAmount: number | null;
  taxKnown: boolean;
  taxUnavailable: boolean;
  taxProfileId: TaxProfileId | null;
  taxLineLabel: string;
  invoiceNote: string | null;
  billingCountry: string | null;
  gstin: string | null;
  settlementCurrency: 'INR';
};

function storedNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** Stored ISO-2 only. Missing country is not defaulted to IN. */
export function storedBillingCountry(raw: unknown): string | null {
  const country = String(raw || '').trim().toUpperCase();
  return ISO2.test(country) ? country : null;
}

const DESTINATION_PROFILE_RE =
  /^(VAT|GST|SALES|NONE)_[A-Z]{2}(_[A-Z0-9]{1,3})?$|^UNLISTED_DESTINATION$|^SALES_US_[A-Z]{2}$|^GST_CA_[A-Z]{2}$/;

export function storedTaxProfileId(raw: unknown): TaxProfileId | null {
  const id = String(raw || '').trim().toUpperCase() as TaxProfileId;
  if (!id) return null;
  if (TAX_PROFILES[id] || DESTINATION_PROFILE_RE.test(id)) return id;
  return null;
}

function storedProfile(invoice: InvoiceTaxRow, order?: InvoiceTaxRow | null): TaxProfile | null {
  const storedId = storedTaxProfileId(invoice.tax_profile) || storedTaxProfileId(order?.tax_profile);
  const country = storedBillingCountry(invoice.billing_country) || storedBillingCountry(order?.billing_country);
  const region = String(invoice.billing_region || order?.billing_region || '').trim().toUpperCase() || null;
  const gstin = String(invoice.buyer_gstin || order?.buyer_gstin || '').trim();

  if (storedId === 'EXPORT_SERVICES') {
    return resolveTaxProfile({
      billingCountry: country,
      taxProfile: 'EXPORT_SERVICES',
      allowHistoricalExport: true,
    });
  }
  if (storedId && lookupTaxProfile(storedId)) return lookupTaxProfile(storedId);
  if (storedId && country) {
    return resolveTaxProfile({ billingCountry: country, billingRegion: region, gstin });
  }

  if (!country) return null;

  // Historical invoices without a stored destination profile stay on the India export path.
  if (country !== 'IN') {
    return resolveTaxProfile({
      billingCountry: country,
      taxProfile: 'EXPORT_SERVICES',
      allowHistoricalExport: true,
    });
  }
  return resolveTaxProfile({ billingCountry: country, gstin });
}

function positiveStoredTax(invoice: InvoiceTaxRow, order?: InvoiceTaxRow | null): number | null {
  const invoiceTax = storedNumber(invoice.tax_amount);
  if (invoiceTax != null && invoiceTax > 0) return invoiceTax;
  const orderTax = storedNumber(order?.tax_amount);
  if (orderTax != null && orderTax > 0) return orderTax;
  return null;
}

function storedZeroTax(invoice: InvoiceTaxRow, order?: InvoiceTaxRow | null): boolean {
  const invoiceTax = storedNumber(invoice.tax_amount);
  if (invoiceTax === 0) return true;
  if (invoiceTax == null) {
    const orderTax = storedNumber(order?.tax_amount);
    return orderTax === 0;
  }
  return false;
}

export function presentInvoiceTax(
  invoice: InvoiceTaxRow,
  order?: InvoiceTaxRow | null
): InvoiceTaxPresentation {
  const billingCountry =
    storedBillingCountry(invoice.billing_country) || storedBillingCountry(order?.billing_country);
  const gstin = String(invoice.buyer_gstin || order?.buyer_gstin || '').trim() || null;
  const profile = storedProfile(invoice, order);
  const positiveTax = positiveStoredTax(invoice, order);

  let taxAmount: number | null = null;
  let taxKnown = false;

  if (positiveTax != null) {
    taxAmount = positiveTax;
    taxKnown = true;
  } else if (storedZeroTax(invoice, order) && profile && profile.rate === 0) {
    taxAmount = 0;
    taxKnown = true;
  }

  const taxUnavailable = !taxKnown;
  const taxLineLabel = taxUnavailable
    ? 'Tax unavailable'
    : profile
      ? profile.label
      : taxAmount === 0
        ? 'Tax stored (0%)'
        : 'Tax stored';

  return {
    taxAmount,
    taxKnown,
    taxUnavailable,
    taxProfileId: profile?.id ?? null,
    taxLineLabel,
    invoiceNote: profile?.invoiceNote ?? null,
    billingCountry,
    gstin,
    settlementCurrency: 'INR',
  };
}
