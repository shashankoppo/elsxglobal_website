import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { quoteUsageInvoiceTax } from '@/lib/billing/usageInvoice';
import {
  clampUsageDays,
  currentRateCard,
  filterUsageRows,
  isUsageInvoice,
  normalizeUsageRow,
  registryUnitPricePaise,
  rollupUsage,
  sanitizeProductFilter,
  unmeteredCatalog,
  type InvoiceLink,
} from '@/lib/usage/explorer';
import { presentUsageExplorerTax } from '@/lib/usage/explorerTax';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

const EXPLORER_LIB = resolve(process.cwd(), 'lib/usage/explorer.ts');
const EXPLORER_TAX = resolve(process.cwd(), 'lib/usage/explorerTax.ts');
const EXPLORER_API = resolve(process.cwd(), 'app/api/portal/usage/explorer/route.ts');
const EXPLORER_PAGE = resolve(process.cwd(), 'app/(portal)/portal/usage/page.tsx');
const ADMIN_USAGE_PAGE = resolve(process.cwd(), 'app/admin/usage/page.tsx');

function usageInvoice(partial: Partial<InvoiceLink> & Pick<InvoiceLink, 'id'>): InvoiceLink {
  return {
    invoice_number: 'VH-USAGE-202612-ABC',
    status: 'pending',
    amount: 100,
    total: 118,
    tax_amount: 18,
    billing_country: 'IN',
    tax_profile: 'IN_B2C',
    buyer_gstin: null,
    created_at: '2026-12-01T00:00:00.000Z',
    payment_method: 'usage_meter:storage',
    usage_invoice: true,
    ...partial,
  };
}

describe('usage explorer honesty', () => {
  it('clamps period to 7 / 30 / 90 and rejects junk product ids', () => {
    expect(clampUsageDays(7)).toBe(7);
    expect(clampUsageDays('90')).toBe(90);
    expect(clampUsageDays('nope')).toBe(30);
    expect(sanitizeProductFilter('STORAGE')).toBe('storage');
    expect(sanitizeProductFilter('all')).toBeNull();
    expect(sanitizeProductFilter('../etc')).toBeNull();
  });

  it('drops rows without a stored amount instead of inventing zeros', () => {
    expect(
      normalizeUsageRow({
        id: 'row-1',
        product_type: 'storage',
        quantity: 2,
        amount_paise: null,
      })
    ).toBeNull();
    const row = normalizeUsageRow({
      id: 'row-2',
      product_type: 'storage',
      quantity: 2,
      unit: 'gb_hours',
      unit_price_paise: 3,
      amount_paise: 6,
      invoiced: false,
    });
    expect(row?.amount_paise).toBe(6);
  });

  it('rolls up stored paise only and keeps unmetered products off the spend table', () => {
    const rows = [
      normalizeUsageRow({
        id: 'a',
        product_type: 'storage',
        quantity: 10,
        unit: 'gb_hours',
        amount_paise: 40,
        invoiced: false,
      })!,
      normalizeUsageRow({
        id: 'b',
        product_type: 'tunnels',
        quantity: 2,
        unit: 'tunnel_hours',
        amount_paise: 10,
        invoiced: true,
      })!,
    ];
    const filtered = filterUsageRows(rows, { product: 'storage', search: 'gb' });
    expect(filtered).toHaveLength(1);
    const rolled = rollupUsage(rows);
    expect(rolled.total_paise).toBe(50);
    expect(rolled.uninvoiced_paise).toBe(40);
    expect(rolled.invoiced_paise).toBe(10);
    expect(rolled.products.map((p) => p.product_type).sort()).toEqual(['storage', 'tunnels']);
    expect(unmeteredCatalog().some((p) => p.id === 'pages')).toBe(true);
    expect(unmeteredCatalog('pages')).toHaveLength(1);
    expect(rollupUsage([]).total_paise).toBe(0);
    expect(rollupUsage([]).record_count).toBe(0);
  });

  it('uses registry rates without treating rate cards as spend', () => {
    expect(registryUnitPricePaise('storage')).toBe(resolveMeterUnitPricePaise('storage'));
    expect(registryUnitPricePaise('pages')).toBeNull();
    const card = currentRateCard();
    expect(card.find((r) => r.product_type === 'tunnels')?.coverage).toBe('metered');
    expect(card.find((r) => r.product_type === 'workers')?.coverage).toBe('unmetered');
  });

  it('quotes India GST on uninvoiced meters from the usage invoice writer', () => {
    const quote = quoteUsageInvoiceTax(100, { billingCountry: 'IN' });
    const tax = presentUsageExplorerTax({
      uninvoicedPaise: 10000,
      invoicedPaise: 0,
      buyer: { billingCountry: 'IN' },
    });

    expect(quote.taxInr).toBe(18);
    expect(tax.source).toBe('quoted_uninvoiced');
    expect(tax.tax_profile_id).toBe('IN_B2C');
    expect(tax.billing_country).toBe('IN');
    expect(tax.tax_rate_percent).toBe(18);
    expect(tax.tax_paise).toBe(1800);
    expect(tax.total_with_tax_paise).toBe(11800);
    expect(tax.settlement_currency).toBe('INR');
    expect(tax.tax_line_label).toMatch(/GST 18%/);
  });

  it('quotes export 0% GST for a non-India buyer instead of a flat 18%', () => {
    const india = presentUsageExplorerTax({
      uninvoicedPaise: 10000,
      invoicedPaise: 0,
      buyer: { billingCountry: 'IN' },
    });
    const uae = presentUsageExplorerTax({
      uninvoicedPaise: 10000,
      invoicedPaise: 0,
      buyer: { billingCountry: 'AE', taxProfile: 'IN_B2C' },
    });
    const writer = quoteUsageInvoiceTax(100, { billingCountry: 'AE', taxProfile: 'IN_B2C' });

    expect(writer.taxProfileId).toBe('EXPORT_SERVICES');
    expect(writer.taxInr).toBe(0);
    expect(uae.tax_profile_id).toBe('EXPORT_SERVICES');
    expect(uae.billing_country).toBe('AE');
    expect(uae.tax_rate_percent).toBe(0);
    expect(uae.tax_paise).toBe(0);
    expect(uae.total_with_tax_paise).toBe(10000);
    expect(uae.tax_line_label).toMatch(/export GST 0%/);
    expect(india.tax_paise).toBeGreaterThan(0);
    expect(uae.settlement_currency).toBe('INR');
  });

  it('shows stored usage-invoice tax for invoiced meters and does not invent 18%', () => {
    const stored = presentUsageExplorerTax({
      uninvoicedPaise: 0,
      invoicedPaise: 10000,
      buyer: { billingCountry: 'AE' },
      invoices: [
        usageInvoice({
          id: 'inv-ae',
          amount: 100,
          tax_amount: 0,
          total: 100,
          billing_country: 'AE',
          tax_profile: 'EXPORT_SERVICES',
        }),
      ],
    });
    const missing = presentUsageExplorerTax({
      uninvoicedPaise: 0,
      invoicedPaise: 10000,
      buyer: { billingCountry: 'IN' },
      invoices: [
        usageInvoice({
          id: 'inv-missing',
          tax_amount: null,
          billing_country: null,
          tax_profile: null,
        }),
      ],
    });

    expect(stored.source).toBe('stored_invoice');
    expect(stored.tax_paise).toBe(0);
    expect(stored.tax_line_label).toMatch(/Stored invoice tax/);
    expect(missing.source).toBe('not_yet_stored');
    expect(missing.tax_known).toBe(false);
    expect(missing.tax_paise).toBeNull();
    expect(missing.tax_line_label).toMatch(/Tax not yet stored/);
  });

  it('identifies usage invoices from stored invoice fields', () => {
    expect(isUsageInvoice({ invoice_number: 'VH-USAGE-202612-ABC' })).toBe(true);
    expect(isUsageInvoice({ payment_method: 'usage_meter:storage' })).toBe(true);
    expect(isUsageInvoice({ invoice_number: 'VH-2026-1', payment_method: 'razorpay' })).toBe(false);
  });

  it('does not keep a blanket 18% GST copy on the usage explorer', () => {
    const lib = readFileSync(EXPLORER_LIB, 'utf8');
    const tax = readFileSync(EXPLORER_TAX, 'utf8');
    const api = readFileSync(EXPLORER_API, 'utf8');
    const page = readFileSync(EXPLORER_PAGE, 'utf8');
    const admin = readFileSync(ADMIN_USAGE_PAGE, 'utf8');

    expect(tax).toMatch(/quoteUsageInvoiceTax/);
    expect(tax).toMatch(/presentInvoiceTax/);
    expect(lib).not.toMatch(/gstSplitPaise/);
    expect(lib).not.toMatch(/GST_RATE/);
    expect(tax).not.toMatch(/gstSplitPaise/);
    expect(api).toMatch(/presentUsageExplorerTax/);
    expect(api).toMatch(/resolveUsageInvoiceBuyerTax/);
    expect(api).not.toMatch(/gstSplitPaise/);
    expect(page).not.toMatch(/GST \$\{data\.gst\.gst_rate_percent\}% indicative/);
    expect(page).not.toMatch(/GST \{data\.gst\.gst_rate_percent\}% is applied/);
    expect(page).not.toMatch(/indicative/);
    expect(admin).not.toMatch(/GST 18% is stored on the invoice/);
    expect(`${lib}\n${tax}\n${api}\n${page}\n${admin}`).not.toMatch(/GST 18% is indicative/);
  });
});
