import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildGstExportRows,
  gstRowsToCsv,
  summarizeGstRows,
  TAX_SPLIT_NOT_STORED_LABEL,
} from '@/lib/billing/gstExport';

const GST_EXPORT = resolve(process.cwd(), 'lib/billing/gstExport.ts');
const ADMIN_ROUTE = resolve(process.cwd(), 'app/api/admin/route.ts');

const indiaInvoice = {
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
};

describe('GSTR-1 export uses stored tax only', () => {
  it('omits unpaid pending invoices from GSTR-1', () => {
    const rows = buildGstExportRows(
      [{ ...indiaInvoice, id: 'inv-pending', status: 'pending' }],
      { taxPeriod: '2026-12' }
    );
    expect(rows).toHaveLength(0);
  });

  it('exports India GST rows from stored amount and stored tax_amount', () => {
    const rows = buildGstExportRows([indiaInvoice], { taxPeriod: '2026-12' });

    expect(rows).toHaveLength(1);
    expect(rows[0].taxableValue).toBe('2960.00');
    expect(rows[0].invoiceValue).toBe('3492.80');
    expect(rows[0].rate).toBe('18.00');
    expect(rows[0].storedTaxInr).toBe('532.80');
    expect(rows[0].taxSplitKnown).toBe(false);
    expect(rows[0].taxSplitLabel).toBe(TAX_SPLIT_NOT_STORED_LABEL);
    expect(rows[0].cgstPaise).toBe(0);
    expect(rows[0].sgstPaise).toBe(0);
    expect(rows[0].igstPaise).toBe(0);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
    expect(summarizeGstRows(rows).splitUnknownCount).toBe(1);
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

describe('GSTR-1 split estimates honesty', () => {
  it('does not 50/50 split stored GST from Maharashtra place of supply', () => {
    const rows = buildGstExportRows([indiaInvoice], { taxPeriod: '2026-12' });
    const csv = gstRowsToCsv(rows);
    const half = (532.8 / 2).toFixed(2);

    expect(rows[0].cgstPaise).toBe(0);
    expect(rows[0].sgstPaise).toBe(0);
    expect(rows[0].igstPaise).toBe(0);
    expect(rows[0].storedTaxPaise).toBe(53280);
    expect(csv).toContain('532.80');
    expect(csv).toContain(TAX_SPLIT_NOT_STORED_LABEL);
    expect(csv).not.toContain(`,${half},${half},`);
    expect(summarizeGstRows(rows).cgstInr).toBe(0);
    expect(summarizeGstRows(rows).sgstInr).toBe(0);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('does not assign stored GST to IGST from a non-Maharashtra place of supply', () => {
    const rows = buildGstExportRows(
      [
        {
          ...indiaInvoice,
          id: 'inv-ka',
          invoice_number: 'VH-KA-1',
          place_of_supply: '29-Karnataka',
        },
      ],
      { taxPeriod: '2026-12' }
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].igstPaise).toBe(0);
    expect(rows[0].cgstPaise).toBe(0);
    expect(rows[0].sgstPaise).toBe(0);
    expect(rows[0].taxSplitKnown).toBe(false);
    expect(rows[0].taxSplitLabel).toBe(TAX_SPLIT_NOT_STORED_LABEL);
    expect(rows[0].storedTaxInr).toBe('532.80');
    expect(gstRowsToCsv(rows)).toContain(TAX_SPLIT_NOT_STORED_LABEL);
    expect(summarizeGstRows(rows).igstInr).toBe(0);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('exports a stored CGST/SGST split from tax_records without inventing IGST', () => {
    const taxRecordsByInvoiceId = new Map([
      [
        'inv-in',
        {
          invoice_id: 'inv-in',
          cgst_paise: 26640,
          sgst_paise: 26640,
          igst_paise: 0,
          total_tax_paise: 53280,
        },
      ],
    ]);
    const rows = buildGstExportRows([indiaInvoice], {
      taxPeriod: '2026-12',
      taxRecordsByInvoiceId,
    });

    expect(rows[0].taxSplitKnown).toBe(true);
    expect(rows[0].taxSplitLabel).toBe('stored');
    expect(rows[0].cgstPaise).toBe(26640);
    expect(rows[0].sgstPaise).toBe(26640);
    expect(rows[0].igstPaise).toBe(0);
    expect(rows[0].storedTaxPaise).toBe(53280);
    expect(gstRowsToCsv(rows)).toContain('266.40,266.40,0.00,stored');
    expect(summarizeGstRows(rows).cgstInr).toBe(266.4);
    expect(summarizeGstRows(rows).sgstInr).toBe(266.4);
    expect(summarizeGstRows(rows).splitKnownCount).toBe(1);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('exports a stored IGST split from tax_records', () => {
    const taxRecordsByInvoiceId = new Map([
      [
        'inv-ka',
        {
          invoice_id: 'inv-ka',
          cgst_paise: 0,
          sgst_paise: 0,
          igst_paise: 53280,
          total_tax_paise: 53280,
        },
      ],
    ]);
    const rows = buildGstExportRows(
      [
        {
          ...indiaInvoice,
          id: 'inv-ka',
          invoice_number: 'VH-KA-1',
          place_of_supply: '29-Karnataka',
        },
      ],
      { taxPeriod: '2026-12', taxRecordsByInvoiceId }
    );

    expect(rows[0].taxSplitKnown).toBe(true);
    expect(rows[0].igstPaise).toBe(53280);
    expect(rows[0].cgstPaise).toBe(0);
    expect(rows[0].sgstPaise).toBe(0);
    expect(summarizeGstRows(rows).igstInr).toBe(532.8);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('treats tax_records with only total_tax_paise as split not stored', () => {
    const taxRecordsByInvoiceId = new Map([
      [
        'inv-in',
        {
          invoice_id: 'inv-in',
          cgst_paise: 0,
          sgst_paise: 0,
          igst_paise: 0,
          total_tax_paise: 53280,
        },
      ],
    ]);
    const rows = buildGstExportRows([indiaInvoice], {
      taxPeriod: '2026-12',
      taxRecordsByInvoiceId,
    });

    expect(rows[0].taxSplitKnown).toBe(false);
    expect(rows[0].taxSplitLabel).toBe(TAX_SPLIT_NOT_STORED_LABEL);
    expect(rows[0].cgstPaise + rows[0].sgstPaise + rows[0].igstPaise).toBe(0);
    expect(rows[0].storedTaxPaise).toBe(53280);
    expect(summarizeGstRows(rows).totalTaxInr).toBe(532.8);
  });

  it('keeps GSTR-1 exporter and export-gstr1 off place-of-supply split invention', () => {
    const src = readFileSync(GST_EXPORT, 'utf8');
    const route = readFileSync(ADMIN_ROUTE, 'utf8');
    const exportBlock = route.split("if (action === 'export-gstr1')")[1]?.split("if (action === 'get-fulfillment-plane')")[0] || '';

    expect(src).not.toMatch(/isIntraMaharashtra/);
    expect(src).not.toMatch(/taxPaiseFromInvoice \/ 2/);
    expect(src).not.toMatch(/place\.startsWith\('27'\)/);
    expect(src).toMatch(/TAX_SPLIT_NOT_STORED_LABEL/);
    expect(src).toMatch(/Settlement stays INR/);
    expect(exportBlock).toMatch(/buildGstExportRows/);
    expect(exportBlock).toMatch(/Do not invent CGST\/SGST\/IGST/);
    expect(exportBlock).not.toMatch(/from\('tax_records'\)\.insert/);
    expect(exportBlock).not.toMatch(/cgst_paise: row\.cgstPaise/);
  });
});
