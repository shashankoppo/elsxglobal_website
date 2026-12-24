import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enrichInvoice, reconstructInvoiceGst } from '@/lib/admin/invoiceDesk';

const ROOT = process.cwd();

function read(rel: string): string {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

describe('admin invoice desk tax repair honesty', () => {
  it('copies stored order tax and keeps settlement in INR', () => {
    const gst = reconstructInvoiceGst(
      { amount: 55917, tax_amount: 0, total: 65982, currency: 'INR', status: 'paid' },
      {
        tax_amount: 10065,
        subtotal: 55917,
        total: 65982,
        tax_profile: 'IN_B2C',
        billing_country: 'IN',
      }
    );
    expect(gst).toEqual({
      amount: 55917,
      tax: 10065,
      total: 65982,
      source: 'order',
      taxProfile: 'IN_B2C',
      billingCountry: 'IN',
      settlementCurrency: 'INR',
    });

    const row = enrichInvoice(
      { invoice_number: 'INV-ORD', amount: 55917, tax_amount: 0, total: 65982, status: 'paid', currency: 'INR' },
      { tax_amount: 10065, subtotal: 55917, total: 65982, tax_profile: 'IN_B2C', billing_country: 'IN' }
    );
    expect(row.display_tax).toBe(10065);
    expect(row.gst_repairable).toBe(true);
    expect(row.gst_source).toBe('order');
  });

  it('does not invent tax by splitting invoice amount and total', () => {
    const invoice = {
      invoice_number: 'INV-SPLIT',
      amount: 55917,
      tax_amount: 0,
      total: 65982,
      status: 'paid',
      currency: 'INR',
      billing_country: 'IN',
    };
    expect(reconstructInvoiceGst(invoice)).toBeNull();
    expect(reconstructInvoiceGst(invoice, { subtotal: 55917, total: 65982, billing_country: 'IN' })).toBeNull();

    const row = enrichInvoice(invoice);
    expect(row.display_tax).toBeNull();
    expect(row.tax_unavailable).toBe(true);
    expect(row.gst_repairable).toBe(false);
    expect(row.gst_source).toBeNull();
  });

  it('does not apply a blanket 18% from an India tax profile without stored tax', () => {
    const gst = reconstructInvoiceGst(
      { amount: 2960, tax_amount: 0, total: 2960, currency: 'INR', status: 'paid' },
      { tax_profile: 'IN_B2C', billing_country: 'IN', subtotal: 2960, total: 2960 }
    );
    expect(gst).toBeNull();

    const row = enrichInvoice(
      { invoice_number: 'INV-IN-MISS', amount: 2960, tax_amount: 0, total: 2960, status: 'paid', currency: 'INR' },
      { tax_profile: 'IN_B2C', billing_country: 'IN' }
    );
    expect(row.display_tax).toBeNull();
    expect(row.tax_unavailable).toBe(true);
    expect(row.gst_repairable).toBe(false);
  });

  it('repairs stored export 0% GST from order tax plus stored profile or country', () => {
    const fromProfile = reconstructInvoiceGst(
      { amount: 2960, tax_amount: null, total: 2960, currency: 'INR', status: 'paid' },
      { tax_amount: 0, tax_profile: 'EXPORT_SERVICES', billing_country: 'AE', subtotal: 2960, total: 2960 }
    );
    expect(fromProfile?.tax).toBe(0);
    expect(fromProfile?.source).toBe('export-zero');
    expect(fromProfile?.taxProfile).toBe('EXPORT_SERVICES');
    expect(fromProfile?.settlementCurrency).toBe('INR');

    const fromCountry = reconstructInvoiceGst(
      { amount: 2960, tax_amount: 0, total: 2960, currency: 'INR', status: 'paid' },
      { tax_amount: 0, billing_country: 'US', subtotal: 2960, total: 2960 }
    );
    expect(fromCountry?.tax).toBe(0);
    expect(fromCountry?.source).toBe('export-zero');
    expect(fromCountry?.billingCountry).toBe('US');
    expect(fromCountry?.taxProfile).toBe('EXPORT_SERVICES');

    const storedExport = enrichInvoice({
      invoice_number: 'INV-EX',
      amount: 2960,
      tax_amount: 0,
      total: 2960,
      status: 'paid',
      currency: 'INR',
      tax_profile: 'EXPORT_SERVICES',
      billing_country: 'AE',
    });
    expect(storedExport.display_tax).toBe(0);
    expect(storedExport.tax_missing).toBe(false);
    expect(storedExport.gst_repairable).toBe(false);
  });

  it('leaves tax unknown when neither invoice nor order stored tax', () => {
    expect(
      reconstructInvoiceGst(
        { amount: 2960, total: 2960, currency: 'INR', status: 'paid' },
        { tax_profile: 'EXPORT_SERVICES', billing_country: 'AE' }
      )
    ).toBeNull();

    const row = enrichInvoice(
      { invoice_number: 'INV-NONE', amount: 2960, total: 2960, status: 'paid', currency: 'INR' },
      { billing_country: 'AE', tax_profile: 'EXPORT_SERVICES' }
    );
    expect(row.display_tax).toBeNull();
    expect(row.tax_unavailable).toBe(true);
    expect(row.gst_repairable).toBe(false);
  });

  it('keeps invoice desk repair sources off split GST, 18% rebuild, and server-only imports', () => {
    const desk = read('lib/admin/invoiceDesk.ts');
    const ui = read('app/admin/components/invoices-desk.tsx');
    const route = read('app/api/admin/route.ts');
    expect(desk).toMatch(/presentInvoiceTax/);
    expect(desk).toMatch(/Settlement stays INR/);
    expect(desk).not.toMatch(/source: 'split'/);
    expect(desk).not.toMatch(/total - amount/);
    expect(desk).not.toMatch(/\/ 1\.18/);
    expect(desk).not.toMatch(/0\.18/);
    expect(ui).not.toMatch(/amount\/total split/);
    expect(ui).toMatch(/stored export 0% GST/);
    expect(ui).not.toMatch(/from 'next\/headers'/);
    expect(ui).not.toMatch(/lib\/supabase\/server/);
    expect(desk).not.toMatch(/from 'next\/headers'/);
    expect(desk).not.toMatch(/lib\/supabase\/server/);
    expect(route).toMatch(/Tax was not invented from amount and total/);
    expect(route).toMatch(/currency: 'INR'/);
  });
});
