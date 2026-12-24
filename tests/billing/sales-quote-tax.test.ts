import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHECKOUT_DEFAULT_COUNTRY } from '@/lib/billing/checkoutTaxPresentation';
import {
  createSalesQuote,
  quoteSalesQuoteTax,
  SALES_QUOTE_DEFAULT_COUNTRY,
} from '@/lib/billing/salesQuotes';
import { resolveTaxProfile, taxAmountForProfile } from '@/lib/billing/taxProfiles';
import { getPlan } from '@/lib/platform/plan-registry';

const SALES_QUOTES_SRC = resolve(process.cwd(), 'lib/billing/salesQuotes.ts');

type QueryResult = { data: unknown; error: null };

function thenableQuery(result: QueryResult, hooks?: { insert?: (row: unknown) => void }) {
  const q: Record<string, unknown> = {};
  const self = () => q;
  q.select = self;
  q.eq = self;
  q.order = self;
  q.limit = self;
  q.insert = (row: unknown) => {
    hooks?.insert?.(row);
    return q;
  };
  q.maybeSingle = async () => result;
  q.then = (resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

describe('sales quote buyer-country tax', () => {
  it('applies India GST from the checkout tax profile', () => {
    const quote = quoteSalesQuoteTax(100000, { billingCountry: 'IN' });
    const profile = resolveTaxProfile({ billingCountry: 'IN' });

    expect(quote.billingCountry).toBe('IN');
    expect(quote.taxProfileId).toBe(profile.id);
    expect(quote.taxProfileId).toBe('IN_B2C');
    expect(quote.taxPaise).toBe(Math.round(taxAmountForProfile(1000, profile) * 100));
    expect(quote.taxPaise).toBe(18000);
    expect(quote.totalPaise).toBe(118000);
    expect(quote.settlementCurrency).toBe('INR');
  });

  it('uses destination VAT for a non-India buyer country', () => {
    const india = quoteSalesQuoteTax(100000, { billingCountry: 'IN' });
    const uae = quoteSalesQuoteTax(100000, {
      billingCountry: 'AE',
      taxProfile: 'IN_B2C',
    });
    const checkoutExport = resolveTaxProfile({ billingCountry: 'AE' });

    expect(uae.billingCountry).toBe('AE');
    expect(uae.taxProfileId).toBe(checkoutExport.id);
    expect(uae.taxProfileId).toBe('VAT_AE');
    expect(uae.taxPaise).toBe(5000);
    expect(uae.totalPaise).toBe(105000);
    expect(india.taxPaise).toBeGreaterThan(0);
    expect(uae.invoiceNote).toMatch(/UAE VAT/);
    expect(uae.invoiceNote).toMatch(/Automated foreign remittance is not shipped/);
    expect(uae.settlementCurrency).toBe('INR');
  });

  it('defaults a missing buyer country to the documented checkout India default', () => {
    const missing = quoteSalesQuoteTax(100000, {});
    const india = quoteSalesQuoteTax(100000, { billingCountry: 'IN' });

    expect(SALES_QUOTE_DEFAULT_COUNTRY).toBe('IN');
    expect(SALES_QUOTE_DEFAULT_COUNTRY).toBe(CHECKOUT_DEFAULT_COUNTRY);
    expect(missing.billingCountry).toBe('IN');
    expect(missing.taxProfileId).toBe(india.taxProfileId);
    expect(missing.taxPaise).toBe(india.taxPaise);
  });

  it('reads list prices from the plan registry and does not change the taxable amount', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const quote = quoteSalesQuoteTax(plan!.price_monthly_paise, { billingCountry: 'IN' });
    expect(quote.amountPaise).toBe(plan!.price_monthly_paise);
    expect(quote.settlementCurrency).toBe('INR');
  });

  it('writes sales quotes from buyer country instead of a blanket 18%', async () => {
    const inserts: Array<Record<string, unknown>> = [];
    const admin = {
      from(table: string) {
        if (table === 'sales_quotes') {
          return thenableQuery(
            { data: { id: 'quote-ae-1', quote_number: 'Q-TEST' }, error: null },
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

    const created = await createSalesQuote(admin as never, {
      planId: 'vps-standard',
      amountPaise: 100000,
      billingCountry: 'AE',
      taxProfile: 'IN_B2C',
    });

    expect(created.id).toBe('quote-ae-1');
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      plan_id: 'vps-standard',
      amount_paise: 100000,
      tax_paise: 5000,
      total_paise: 105000,
      currency: 'INR',
      billing_country: 'AE',
      tax_profile: 'VAT_AE',
    });
  });

  it('does not keep a blanket 18% multiplier in the sales quote writer', () => {
    const src = readFileSync(SALES_QUOTES_SRC, 'utf8');
    expect(src).toMatch(/quoteSalesQuoteTax/);
    expect(src).toMatch(/presentCheckoutTax/);
    expect(src).toMatch(/SALES_QUOTE_DEFAULT_COUNTRY/);
    expect(src).not.toMatch(/\*\s*0\.18/);
    expect(src).not.toMatch(/amountPaise \* 0\.18/);
  });
});
