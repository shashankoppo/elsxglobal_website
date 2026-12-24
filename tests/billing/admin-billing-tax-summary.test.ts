import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  summarizeAdminBillingTax,
  TAX_NOT_STORED_LABEL,
} from '@/lib/billing/adminBillingTaxSummary';
import { TAX_PROFILES } from '@/lib/billing/taxProfiles';

const ADMIN_BILLING = resolve(process.cwd(), 'app/admin/billing/page.tsx');
const SUMMARY_LIB = resolve(process.cwd(), 'lib/billing/adminBillingTaxSummary.ts');
const ADMIN_ROUTE = resolve(process.cwd(), 'app/api/admin/route.ts');

const indiaInvoice = {
  id: 'inv-in',
  invoice_number: 'VH-IN-1',
  amount: 2960,
  tax_amount: 532.8,
  total: 3492.8,
  tax_profile: 'IN_B2C',
  billing_country: 'IN',
  status: 'paid',
  created_at: '2026-12-01T10:00:00.000Z',
};

const exportInvoice = {
  id: 'inv-ex',
  invoice_number: 'VH-EX-1',
  amount: 2960,
  tax_amount: 0,
  total: 2960,
  tax_profile: 'EXPORT_SERVICES',
  billing_country: 'AE',
  status: 'paid',
  created_at: '2026-12-02T10:00:00.000Z',
};

const missingInvoice = {
  id: 'inv-miss',
  invoice_number: 'VH-MISS-1',
  amount: 2960,
  tax_amount: 0,
  total: 2960,
  billing_country: 'IN',
  tax_profile: 'IN_B2C',
  status: 'paid',
  created_at: '2026-12-03T10:00:00.000Z',
};

describe('admin billing tax summary honesty', () => {
  it('sums stored India GST from tax_amount and tax_profile', () => {
    const summary = summarizeAdminBillingTax([indiaInvoice], { taxPeriod: '2026-12' });
    expect(summary.indiaCount).toBe(1);
    expect(summary.indiaGstInr).toBe(532.8);
    expect(summary.indiaTaxableInr).toBe(2960);
    expect(summary.exportCount).toBe(0);
    expect(summary.unknownCount).toBe(0);
    expect(summary.settlementCurrency).toBe('INR');
    expect(summary.indiaProfileLabel).toMatch(/India GST/);
  });

  it('keeps export / non-IN 0% GST distinct from India GST', () => {
    const fromCountry = {
      ...exportInvoice,
      id: 'inv-us',
      invoice_number: 'VH-EX-2',
      tax_profile: null,
      billing_country: 'US',
    };
    const summary = summarizeAdminBillingTax([indiaInvoice, exportInvoice, fromCountry], {
      taxPeriod: '2026-12',
    });
    expect(summary.indiaCount).toBe(1);
    expect(summary.indiaGstInr).toBe(532.8);
    expect(summary.exportCount).toBe(2);
    expect(summary.exportGstInr).toBe(0);
    expect(summary.exportTaxableInr).toBe(5920);
    expect(summary.unknownCount).toBe(0);
    expect(summary.exportProfileLabel).toBe(TAX_PROFILES.EXPORT_SERVICES.label);
    expect(summary.settlementCurrency).toBe('INR');
  });

  it('labels missing stored tax as not stored and does not fill 18% GST', () => {
    const inventedTax = Math.round(2960 * 0.18 * 100) / 100;
    const inclusive = {
      id: 'inv-inclusive',
      invoice_number: 'VH-MISS-2',
      tax_amount: 0,
      total: 3492.8,
      status: 'paid',
      created_at: '2026-12-04T10:00:00.000Z',
    };
    const summary = summarizeAdminBillingTax([missingInvoice, inclusive], { taxPeriod: '2026-12' });
    expect(summary.unknownCount).toBe(2);
    expect(summary.unknownLabel).toBe(TAX_NOT_STORED_LABEL);
    expect(summary.indiaGstInr).toBe(0);
    expect(summary.indiaTaxableInr).toBe(0);
    expect(summary.exportCount).toBe(0);
    expect(summary.indiaGstInr).not.toBe(inventedTax);
    expect(summary.indiaGstInr).not.toBe(Math.round((3492.8 - 3492.8 / 1.18) * 100) / 100);
  });

  it('does not recompute historical invoices with a blanket 18%', () => {
    const summary = summarizeAdminBillingTax(
      [
        {
          ...indiaInvoice,
          tax_amount: 100,
          total: 3060,
        },
      ],
      { taxPeriod: '2026-12' }
    );
    expect(summary.indiaGstInr).toBe(100);
    expect(summary.indiaGstInr).not.toBe(532.8);
    expect(summary.indiaTaxableInr).toBe(2960);
  });

  it('uses stored order tax when the invoice row omitted tax_amount', () => {
    const summary = summarizeAdminBillingTax(
      [
        {
          id: 'inv-order-tax',
          invoice_number: 'VH-ORD-1',
          amount: 2960,
          tax_amount: 0,
          total: 3492.8,
          status: 'paid',
          created_at: '2026-12-05T10:00:00.000Z',
          order_tax_amount: 532.8,
          order_tax_profile: 'IN_B2B',
          order_billing_country: 'IN',
        },
      ],
      { taxPeriod: '2026-12' }
    );
    expect(summary.indiaCount).toBe(1);
    expect(summary.indiaGstInr).toBe(532.8);
    expect(summary.unknownCount).toBe(0);
  });

  it('wires the admin billing tax tab and get-invoices list to stored tax only', () => {
    const page = readFileSync(ADMIN_BILLING, 'utf8');
    const lib = readFileSync(SUMMARY_LIB, 'utf8');
    const route = readFileSync(ADMIN_ROUTE, 'utf8');

    expect(page).toMatch(/summarizeAdminBillingTax/);
    expect(page).toMatch(/tax not stored/i);
    expect(page).toMatch(/Export of services \(0% GST\)/);
    expect(page).not.toMatch(/CGST 9% \+ SGST 9%/);
    expect(page).not.toMatch(/IGST 18%/);
    expect(page).not.toMatch(/cgst \+= taxInr \/ 2/);
    expect(page).not.toMatch(/\/ 1\.18/);
    expect(page).not.toMatch(/from 'next\/headers'/);
    expect(page).not.toMatch(/lib\/supabase\/server/);
    expect(lib).toMatch(/presentInvoiceTax/);
    expect(lib).not.toMatch(/\/ 1\.18/);
    expect(lib).not.toMatch(/\* 0\.18/);
    expect(route).toMatch(/order_tax_amount/);
    expect(route).toMatch(/get-invoices/);
  });
});
