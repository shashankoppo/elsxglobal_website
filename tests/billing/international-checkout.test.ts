import { describe, expect, it } from 'vitest';
import { convertInrToChargeCurrency } from '@/lib/billing/fxConvert';
import { presentCheckoutTax } from '@/lib/billing/checkoutTaxPresentation';
import { resolveTaxProfile } from '@/lib/billing/taxProfiles';
import { ISO_BILLING_COUNTRIES } from '@/lib/billing/isoBillingCountries';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('international checkout tax, FX, and Stripe charge path', () => {
  it('lists ISO billing countries including India and unlisted destinations', () => {
    const ids = ISO_BILLING_COUNTRIES.map((c) => c.id);
    expect(ids).toContain('IN');
    expect(ids).toContain('DE');
    expect(ids).toContain('US');
    expect(ids).toContain('KE');
    expect(ids.length).toBeGreaterThan(150);
  });

  it('applies EU VAT, UK VAT, and India GST from the buyer country', () => {
    expect(resolveTaxProfile({ billingCountry: 'DE' }).id).toBe('VAT_DE');
    expect(resolveTaxProfile({ billingCountry: 'DE' }).rate).toBe(0.19);
    expect(resolveTaxProfile({ billingCountry: 'GB' }).rate).toBe(0.2);
    expect(resolveTaxProfile({ billingCountry: 'IN' }).rate).toBe(0.18);
    expect(presentCheckoutTax({ billingCountry: 'DE' }).chargeCurrency).toBe('EUR');
  });

  it('converts INR books into buyer charge currency with an estimated snapshot', () => {
    const usd = convertInrToChargeCurrency(845, 'USD');
    expect(usd.booksCurrency).toBe('INR');
    expect(usd.chargeCurrency).toBe('USD');
    expect(usd.status).toBe('estimated');
    expect(usd.chargeAmountMinor).toBe(1000);
    const inr = convertInrToChargeCurrency(100, 'INR');
    expect(inr.chargeAmountMinor).toBe(10000);
    expect(inr.status).toBe('identity');
  });

  it('charges unlisted ISO countries in USD at 0% destination tax', () => {
    const kenya = presentCheckoutTax({ billingCountry: 'KE' });
    expect(kenya.taxProfileId).toBe('UNLISTED_DESTINATION');
    expect(kenya.taxRate).toBe(0);
    expect(kenya.chargeCurrency).toBe('USD');
    expect(kenya.regionError).toBeNull();
  });

  it('wires Stripe multi-currency checkout on the active checkout client', () => {
    const client = readFileSync(
      resolve(process.cwd(), 'app/(vaulthost)/vaulthost/checkout/checkout-client.tsx'),
      'utf8'
    );
    const stripe = readFileSync(resolve(process.cwd(), 'lib/payments/providers/stripe.ts'), 'utf8');
    expect(client).toMatch(/ISO_BILLING_COUNTRIES/);
    expect(client).toMatch(/provider: 'stripe'/);
    expect(client).toMatch(/convertInrToChargeCurrency/);
    expect(stripe).toMatch(/checkout\/sessions/);
    expect(stripe).not.toMatch(/currency: 'inr'/);
  });
});
