import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';
import { enrichInvoice, reconstructInvoiceGst } from '@/lib/admin/invoiceDesk';
import { TAX_PROFILES } from '@/lib/billing/taxProfiles';

const CHECKOUT_PAGE = resolve(process.cwd(), 'app/(vaulthost)/vaulthost/checkout/page.tsx');
const INVOICE_DESK = resolve(process.cwd(), 'lib/admin/invoiceDesk.ts');
const ADMIN_BILLING = resolve(process.cwd(), 'app/admin/billing/page.tsx');

describe('portal/admin invoice tax presentation', () => {
  it('shows stored India GST from tax_amount and tax_profile', () => {
    const presented = presentInvoiceTax({
      tax_amount: 532.8,
      tax_profile: 'IN_B2C',
      billing_country: 'IN',
      amount: 2960,
      total: 3492.8,
    });
    expect(presented.taxKnown).toBe(true);
    expect(presented.taxUnavailable).toBe(false);
    expect(presented.taxAmount).toBe(532.8);
    expect(presented.taxProfileId).toBe('IN_B2C');
    expect(presented.taxLineLabel).toBe(TAX_PROFILES.IN_B2C.label);
    expect(presented.settlementCurrency).toBe('INR');

    const row = enrichInvoice({
      invoice_number: 'INV-IN',
      tax_amount: 532.8,
      tax_profile: 'IN_B2C',
      billing_country: 'IN',
      amount: 2960,
      total: 3492.8,
      status: 'paid',
      currency: 'INR',
    });
    expect(row.display_tax).toBe(532.8);
    expect(row.tax_missing).toBe(false);
    expect(row.tax_unavailable).toBe(false);
    expect(row.tax_profile).toBe('IN_B2C');
  });

  it('shows stored export 0% GST without treating zero tax as missing India GST', () => {
    const presented = presentInvoiceTax({
      tax_amount: 0,
      tax_profile: 'EXPORT_SERVICES',
      billing_country: 'AE',
      amount: 2960,
      total: 2960,
    });
    expect(presented.taxKnown).toBe(true);
    expect(presented.taxAmount).toBe(0);
    expect(presented.taxProfileId).toBe('EXPORT_SERVICES');
    expect(presented.taxLineLabel).toBe(TAX_PROFILES.EXPORT_SERVICES.label);
    expect(presented.invoiceNote).toMatch(/0% GST/);
    expect(presented.invoiceNote).toMatch(/Not foreign VAT remittance/);

    const fromCountry = presentInvoiceTax({
      tax_amount: 0,
      billing_country: 'US',
      amount: 2960,
      total: 2960,
    });
    expect(fromCountry.taxKnown).toBe(true);
    expect(fromCountry.taxAmount).toBe(0);
    expect(fromCountry.taxProfileId).toBe('EXPORT_SERVICES');

    const row = enrichInvoice({
      invoice_number: 'INV-EX',
      tax_amount: 0,
      tax_profile: 'EXPORT_SERVICES',
      billing_country: 'AE',
      amount: 2960,
      total: 2960,
      status: 'paid',
      currency: 'INR',
    });
    expect(row.display_tax).toBe(0);
    expect(row.tax_missing).toBe(false);
    expect(row.tax_unavailable).toBe(false);
    expect(reconstructInvoiceGst({
      tax_amount: 0,
      tax_profile: 'EXPORT_SERVICES',
      billing_country: 'AE',
      amount: 2960,
      total: 2960,
      currency: 'INR',
    })).toBeNull();
  });

  it('does not invent 18% GST when tax is missing', () => {
    const presented = presentInvoiceTax({
      tax_amount: 0,
      amount: 2960,
      total: 2960,
      currency: 'INR',
    });
    expect(presented.taxKnown).toBe(false);
    expect(presented.taxUnavailable).toBe(true);
    expect(presented.taxAmount).toBeNull();
    expect(presented.taxLineLabel).toBe('Tax unavailable');
    expect(presented.taxProfileId).toBeNull();

    const indiaDefaultZero = presentInvoiceTax({
      tax_amount: 0,
      tax_profile: 'IN_B2C',
      billing_country: 'IN',
      amount: 2960,
      total: 2960,
    });
    expect(indiaDefaultZero.taxKnown).toBe(false);
    expect(indiaDefaultZero.taxAmount).toBeNull();

    expect(
      reconstructInvoiceGst({
        amount: 2960,
        tax_amount: 0,
        total: 2960,
        currency: 'INR',
        billing_country: 'IN',
      })
    ).toBeNull();

    const row = enrichInvoice({
      invoice_number: 'INV-MISS',
      amount: 2960,
      tax_amount: 0,
      total: 2960,
      status: 'paid',
      currency: 'INR',
      billing_country: 'IN',
    });
    expect(row.display_tax).toBeNull();
    expect(row.tax_unavailable).toBe(true);
    expect(row.gst_repairable).toBe(false);
    expect(Number(row.display_tax || 0)).not.toBeGreaterThan(400);
  });

  it('does not keep inclusive 18% reconstruction in invoice presentation sources', () => {
    const desk = readFileSync(INVOICE_DESK, 'utf8');
    const billing = readFileSync(ADMIN_BILLING, 'utf8');
    const checkout = readFileSync(CHECKOUT_PAGE, 'utf8');
    expect(desk).not.toMatch(/inclusive-18/);
    expect(desk).not.toMatch(/\/ 1\.18/);
    expect(desk).not.toMatch(/source: 'split'/);
    expect(desk).not.toMatch(/total - amount/);
    expect(billing).not.toMatch(/\/ 1\.18/);
    expect(checkout).not.toMatch(/GST invoice included/);
    expect(checkout).toMatch(/buyer billing country/);
  });
});
