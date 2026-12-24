import { describe, expect, it } from 'vitest';
import { resolveTaxProfile, taxAmountForProfile } from '@/lib/billing/taxProfiles';
import { DomainError } from '@/lib/modules/errors';
import {
  quoteResellerBuyerTax,
  quoteResellerOrderTax,
  RESELLER_CHECKOUT_DEFAULT_COUNTRY,
} from '@/lib/modules/reseller/order-tax';
import { presentResellerCommerce } from '@/lib/modules/reseller/tax-presentation';
import { getPlan } from '@/lib/platform/plan-registry';

describe('reseller createOrder buyer-country tax', () => {
  it('reads list prices from the plan registry and applies India GST via checkout profiles', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const quote = quoteResellerOrderTax({
      planId: 'vps-standard',
      billingCycle: 'monthly',
      billingCountry: 'IN',
    });
    const checkoutProfile = resolveTaxProfile({ billingCountry: 'IN' });
    const subtotalInr = Number(plan!.price_monthly_paise) / 100;

    expect(quote.listPricePaise).toBe(plan!.price_monthly_paise);
    expect(quote.subtotalInr).toBe(subtotalInr);
    expect(quote.taxProfileId).toBe(checkoutProfile.id);
    expect(quote.taxRate).toBe(0.18);
    expect(quote.taxInr).toBe(taxAmountForProfile(subtotalInr, checkoutProfile));
    expect(quote.totalInr).toBe(subtotalInr + quote.taxInr);
    expect(quote.billingCountry).toBe('IN');
  });

  it('uses destination VAT for a non-India buyer country on the same registry list price', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const india = quoteResellerOrderTax({
      planId: 'vps-standard',
      billingCycle: 'monthly',
      billingCountry: 'IN',
    });
    const uae = quoteResellerOrderTax({
      planId: 'vps-standard',
      billingCycle: 'monthly',
      billingCountry: 'AE',
    });
    const checkoutExport = resolveTaxProfile({ billingCountry: 'AE' });

    expect(uae.listPricePaise).toBe(plan!.price_monthly_paise);
    expect(uae.subtotalInr).toBe(india.subtotalInr);
    expect(uae.taxProfileId).toBe(checkoutExport.id);
    expect(uae.taxProfileId).toBe('VAT_AE');
    expect(uae.taxRate).toBe(0.05);
    expect(uae.taxInr).toBe(taxAmountForProfile(uae.subtotalInr, checkoutExport));
    expect(uae.totalInr).toBe(uae.subtotalInr + uae.taxInr);
    expect(uae.totalPaise).toBe(Math.round(uae.totalInr * 100));
    expect(india.taxInr).toBeGreaterThan(0);
  });

  it('defaults a missing buyer country to the checkout India default', () => {
    const missing = quoteResellerBuyerTax(2960, {});
    const india = quoteResellerBuyerTax(2960, { billingCountry: 'IN' });
    expect(RESELLER_CHECKOUT_DEFAULT_COUNTRY).toBe('IN');
    expect(missing.billingCountry).toBe('IN');
    expect(missing.taxProfileId).toBe(india.taxProfileId);
    expect(missing.taxInr).toBe(india.taxInr);
  });

  it('fails closed when India B2B is requested without a GSTIN', () => {
    expect(() =>
      quoteResellerBuyerTax(2960, { billingCountry: 'IN', taxProfile: 'IN_B2B' })
    ).toThrow(DomainError);
  });

  it('fails closed when an India buyer types an incomplete GSTIN', () => {
    expect(() =>
      quoteResellerBuyerTax(2960, { billingCountry: 'IN', buyerGstin: '27AAAAA0000A1Z' })
    ).toThrow(DomainError);
  });

  it('does not claim a flat 18% GST on every reseller-placed order', () => {
    const commerce = presentResellerCommerce({
      jurisdiction: 'IN',
      gst_number: '27AAAAA0000A1Z5',
      tax_id: '27AAAAA0000A1Z5',
    });
    const limits = commerce.limits.join(' ');
    expect(limits).not.toMatch(/currently add 18% GST on registry list prices/i);
    expect(limits).not.toMatch(/India invoices use GST 18%/i);
    expect(limits).toMatch(/buyer billing country tax profile/i);
    expect(limits).toMatch(/Settlement stays INR/);
    expect(commerce.invoiceNote).not.toMatch(/India invoices use GST 18%/i);
  });
});
