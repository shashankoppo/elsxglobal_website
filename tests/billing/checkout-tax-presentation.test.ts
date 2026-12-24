import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveTaxProfile, taxAmountForProfile } from '@/lib/billing/taxProfiles';
import {
  CHECKOUT_B2B_GSTIN_ERROR,
  CHECKOUT_DEFAULT_COUNTRY,
  presentCheckoutTax,
  quoteCheckoutRegistryTax,
} from '@/lib/billing/checkoutTaxPresentation';
import { getPlan } from '@/lib/platform/plan-registry';

const CHECKOUT_CLIENT = resolve(
  process.cwd(),
  'app/(vaulthost)/vaulthost/checkout/checkout-client.tsx'
);

describe('VaultHost checkout tax presentation', () => {
  it('reads list prices from the plan registry and applies India GST via checkout profiles', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const quote = quoteCheckoutRegistryTax({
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
    expect(quote.payableTotalInr).toBe(subtotalInr + quote.taxInr);
    expect(quote.billingCountry).toBe('IN');
    expect(quote.taxLineLabel).toMatch(/India B2C/);
  });

  it('uses destination VAT for a non-India buyer country on the same registry list price', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const india = quoteCheckoutRegistryTax({
      planId: 'vps-standard',
      billingCycle: 'monthly',
      billingCountry: 'IN',
    });
    const uae = quoteCheckoutRegistryTax({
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
    expect(uae.payableTotalInr).toBe(uae.subtotalInr + uae.taxInr);
    expect(india.taxInr).toBeGreaterThan(0);
    expect(uae.taxLineLabel).toMatch(/UAE VAT/);
    expect(uae.invoiceNote).toMatch(/Automated foreign remittance is not shipped/);
    expect(uae.chargeCurrency).toBe('AED');
  });

  it('requires a US state and applies the state sales-tax snapshot', () => {
    const missing = presentCheckoutTax({ billingCountry: 'US' });
    expect(missing.regionError).toMatch(/US billing state/);
    const california = presentCheckoutTax({ billingCountry: 'US', billingRegion: 'CA' });
    expect(california.regionError).toBeNull();
    expect(california.taxProfileId).toBe('SALES_US_CA');
    expect(california.taxRate).toBe(0.0882);
    expect(california.chargeCurrency).toBe('USD');
  });

  it('defaults a missing buyer country to the checkout India default', () => {
    const missing = presentCheckoutTax({});
    const india = presentCheckoutTax({ billingCountry: 'IN' });
    expect(CHECKOUT_DEFAULT_COUNTRY).toBe('IN');
    expect(missing.billingCountry).toBe('IN');
    expect(missing.taxProfileId).toBe(india.taxProfileId);
    expect(missing.taxRate).toBe(india.taxRate);
  });

  it('fails closed when India B2B is requested without a GSTIN', () => {
    const explicit = presentCheckoutTax({ billingCountry: 'IN', taxProfile: 'IN_B2B' });
    expect(explicit.requiresGstin).toBe(true);
    expect(explicit.gstinError).toBe(CHECKOUT_B2B_GSTIN_ERROR);

    const partial = presentCheckoutTax({ billingCountry: 'IN', buyerGstin: '27AAAAA0000A1Z' });
    expect(partial.taxProfileId).toBe('IN_B2B');
    expect(partial.gstinError).toBe(CHECKOUT_B2B_GSTIN_ERROR);

    const complete = presentCheckoutTax({
      billingCountry: 'IN',
      buyerGstin: '27AAAAA0000A1Z5',
    });
    expect(complete.taxProfileId).toBe('IN_B2B');
    expect(complete.gstinError).toBeNull();
    expect(complete.taxRate).toBe(0.18);
  });

  it('does not keep a flat 18% GST copy for every checkout country', () => {
    const src = readFileSync(CHECKOUT_CLIENT, 'utf8');
    expect(src).toMatch(/presentCheckoutTax/);
    expect(src).toMatch(/taxRate: taxPresentation\.taxRate/);
    expect(src).toMatch(/reseller_slug/);
    expect(src).not.toMatch(/IGST \/ GST \(18%\)/);
    expect(src).not.toMatch(/18% GST tax invoice \(INR billing — always included\)/);
    expect(src).not.toMatch(/18% GST tax invoice/);
  });
});
