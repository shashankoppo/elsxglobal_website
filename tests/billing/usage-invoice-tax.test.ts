import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHECKOUT_DEFAULT_COUNTRY } from '@/lib/billing/checkoutTaxPresentation';
import { resolveTaxProfile, taxAmountForProfile } from '@/lib/billing/taxProfiles';
import { renewalPeriodApplied } from '@/lib/billing/subscriptionLifecycle';
import {
  invoiceUnbilledUsage,
  quoteInclusivePeriodTax,
  quoteUsageInvoiceTax,
  USAGE_INVOICE_DEFAULT_COUNTRY,
} from '@/lib/billing/usageInvoice';

const USAGE_INVOICE_SRC = resolve(process.cwd(), 'lib/billing/usageInvoice.ts');

type QueryResult = { data: unknown; error: null };

function thenableQuery(result: QueryResult, hooks?: { insert?: (row: unknown) => void }) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = self;
  q.eq = self;
  q.order = self;
  q.limit = self;
  q.in = self;
  q.update = self;
  q.insert = (row: unknown) => {
    hooks?.insert?.(row);
    return q;
  };
  q.maybeSingle = async () => result;
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

describe('usage invoice buyer-country tax', () => {
  it('applies India GST from the checkout tax profile', () => {
    const quote = quoteUsageInvoiceTax(1000, { billingCountry: 'IN' });
    const profile = resolveTaxProfile({ billingCountry: 'IN' });

    expect(quote.billingCountry).toBe('IN');
    expect(quote.taxProfileId).toBe(profile.id);
    expect(quote.taxProfileId).toBe('IN_B2C');
    expect(quote.taxInr).toBe(taxAmountForProfile(1000, profile));
    expect(quote.taxInr).toBe(180);
    expect(quote.totalInr).toBe(1180);
    expect(quote.settlementCurrency).toBe('INR');
  });

  it('uses destination VAT for a non-India buyer country', () => {
    const india = quoteUsageInvoiceTax(1000, { billingCountry: 'IN' });
    const uae = quoteUsageInvoiceTax(1000, {
      billingCountry: 'AE',
      taxProfile: 'IN_B2C',
    });
    const checkoutExport = resolveTaxProfile({ billingCountry: 'AE' });

    expect(uae.billingCountry).toBe('AE');
    expect(uae.taxProfileId).toBe(checkoutExport.id);
    expect(uae.taxProfileId).toBe('VAT_AE');
    expect(uae.taxInr).toBe(50);
    expect(uae.totalInr).toBe(1050);
    expect(india.taxInr).toBeGreaterThan(0);
    expect(uae.invoiceNote).toMatch(/UAE VAT/);
    expect(uae.invoiceNote).toMatch(/Automated foreign remittance is not shipped/);
    expect(uae.settlementCurrency).toBe('INR');
  });

  it('defaults a missing buyer country to the documented checkout India default', () => {
    const missing = quoteUsageInvoiceTax(1000, {});
    const india = quoteUsageInvoiceTax(1000, { billingCountry: 'IN' });

    expect(USAGE_INVOICE_DEFAULT_COUNTRY).toBe('IN');
    expect(USAGE_INVOICE_DEFAULT_COUNTRY).toBe(CHECKOUT_DEFAULT_COUNTRY);
    expect(missing.billingCountry).toBe('IN');
    expect(missing.taxProfileId).toBe(india.taxProfileId);
    expect(missing.taxInr).toBe(india.taxInr);
  });

  it('writes usage invoices from the last order tax profile instead of a blanket 18%', async () => {
    const inserts: Array<Record<string, unknown>> = [];
    const usageRows = [
      {
        id: 'usage-ae-1',
        user_id: 'user-ae',
        product_type: 'storage',
        amount_paise: 100000,
        quantity: 1,
        unit: 'gb_hour',
        billing_period_start: '2026-12-01T00:00:00.000Z',
        billing_period_end: '2026-12-31T00:00:00.000Z',
      },
    ];

    const admin = {
      from(table: string) {
        if (table === 'usage_records') {
          return thenableQuery({ data: usageRows, error: null });
        }
        if (table === 'hosting_orders') {
          return thenableQuery({
            data: {
              billing_country: 'AE',
              tax_profile: 'EXPORT_SERVICES',
              buyer_gstin: null,
            },
            error: null,
          });
        }
        if (table === 'hosting_invoices') {
          return thenableQuery(
            { data: { id: 'inv-ae-1' }, error: null },
            {
              insert: (row) => {
                inserts.push(row as Record<string, unknown>);
              },
            }
          );
        }
        return thenableQuery({ data: null, error: null });
      },
    };

    const result = await invoiceUnbilledUsage(admin as never, { limit: 10 });
    expect(result.invoiceIds).toEqual(['inv-ae-1']);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      user_id: 'user-ae',
      amount: 1000,
      tax_amount: 50,
      total: 1050,
      currency: 'INR',
      billing_country: 'AE',
      tax_profile: 'VAT_AE',
    });
  });

  it('treats a renewal as applied only after the server period moves past the invoice due date', () => {
    expect(renewalPeriodApplied('2027-01-31T00:00:00.000Z', '2026-12-31T00:00:00.000Z')).toBe(true);
    expect(renewalPeriodApplied('2026-12-31T00:00:00.000Z', '2026-12-31T00:00:00.000Z')).toBe(false);
  });

  it('does not tax a GST-inclusive renewal total a second time', () => {
    const first = quoteUsageInvoiceTax(2960, { billingCountry: 'IN' });
    const renewal = quoteInclusivePeriodTax(first.totalInr, { billingCountry: 'IN' });
    expect(renewal.amountInr).toBe(2960);
    expect(renewal.taxInr).toBe(first.taxInr);
    expect(renewal.totalInr).toBe(first.totalInr);
  });

  it('does not keep a blanket 18% multiplier in the usage invoice writer', () => {
    const src = readFileSync(USAGE_INVOICE_SRC, 'utf8');
    expect(src).toMatch(/quoteUsageInvoiceTax/);
    expect(src).toMatch(/presentCheckoutTax/);
    expect(src).toMatch(/USAGE_INVOICE_DEFAULT_COUNTRY/);
    expect(src).not.toMatch(/\*\s*0\.18/);
    expect(src).not.toMatch(/amountInr \* 0\.18/);
  });
});
