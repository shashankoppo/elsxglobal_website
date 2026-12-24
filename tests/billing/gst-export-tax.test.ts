import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGstExportRows, gstRowsToCsv, summarizeGstRows } from '@/lib/billing/gstExport';

const GST_EXPORT = resolve(process.cwd(), 'lib/billing/gstExport.ts');

describe('GSTR-1 export uses stored tax only', () => {
  it('exports India GST rows from stored amount and stored tax_amount', () => {
    const rows = buildGstExportRows(
      [
        {
          id: 'inv-in',
          invoice_number: 'VH-IN-1',
          user_id: 'u1',
          amount: 2960,
          tax_amount: 532.8,
          total: 3492.8,
          tax_profile: 'IN_B2C',
          billing_country: 'IN',
          status: 'paid',
          created_at: '2026-12-01T10:00:00.000Z',
          customer_name: 'Acme India',
          place_of_supply: '27-Maharashtra',
        },
      ],
      { taxPeriod: '2026-12' }
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].taxableValue).toBe('2960.00');
    expect(rows[0].invoiceValue).toBe('3492.80');
    expect(rows[0].rate).toBe('18.00');
    expect(rows[0].cgstPaise + rows[0].sgstPaise).toBe(53280);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('omits export-of-services 0% rows from India GSTR-1 tables', () => {
    const rows = buildGstExportRows(
      [
        {
          id: 'inv-ex',
          invoice_number: 'VH-EX-1',
          user_id: 'u2',
          amount: 2960,
          tax_amount: 0,
          total: 2960,
          tax_profile: 'EXPORT_SERVICES',
          billing_country: 'AE',
          status: 'paid',
          created_at: '2026-12-02T10:00:00.000Z',
          customer_name: 'Gulf Buyer',
        },
        {
          id: 'inv-us',
          invoice_number: 'VH-EX-2',
          amount: 2960,
          tax_amount: 0,
          total: 2960,
          billing_country: 'US',
          status: 'paid',
          created_at: '2026-12-03T10:00:00.000Z',
        },
      ],
      { taxPeriod: '2026-12' }
    );

    expect(rows).toHaveLength(0);
    expect(gstRowsToCsv(rows).split('\n')).toHaveLength(1);
  });

  it('does not turn missing tax into 18% GST via total / 1.18', () => {
    const inventedTaxable = (3492.8 / 1.18).toFixed(2);
    const rows = buildGstExportRows(
      [
        {
          id: 'inv-miss',
          invoice_number: 'VH-MISS-1',
          amount: 2960,
          tax_amount: 0,
          total: 2960,
          billing_country: 'IN',
          tax_profile: 'IN_B2C',
          status: 'paid',
          created_at: '2026-12-04T10:00:00.000Z',
        },
        {
          id: 'inv-inclusive',
          invoice_number: 'VH-MISS-2',
          tax_amount: 0,
          total: 3492.8,
          status: 'paid',
          created_at: '2026-12-05T10:00:00.000Z',
        },
      ],
      { taxPeriod: '2026-12' }
    );

    expect(rows).toHaveLength(0);
    expect(rows.map((r) => r.taxableValue)).not.toContain(inventedTaxable);
    expect(gstRowsToCsv(rows)).not.toContain(inventedTaxable);
  });

  it('keeps an empty export empty and never invents sample rows', () => {
    const empty = buildGstExportRows([], { taxPeriod: '2026-12' });
    expect(empty).toHaveLength(0);
    expect(gstRowsToCsv(empty).split('\n')).toHaveLength(1);
    expect(summarizeGstRows(empty).count).toBe(0);

    const noPaid = buildGstExportRows(
      [
        {
          id: 'inv-void',
          amount: 1000,
          tax_amount: 180,
          total: 1180,
          status: 'void',
          created_at: '2026-12-01T11:00:00.000Z',
        },
      ],
      { taxPeriod: '2026-12' }
    );
    expect(noPaid).toHaveLength(0);
  });

  it('does not keep inclusive 18% reconstruction in the GSTR-1 exporter', () => {
    const src = readFileSync(GST_EXPORT, 'utf8');
    expect(src).not.toMatch(/\/ 1\.18/);
    expect(src).not.toMatch(/GST_RATE_PERCENT/);
    expect(src).toMatch(/presentInvoiceTax/);
  });
});
