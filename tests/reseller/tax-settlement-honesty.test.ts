import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { presentCheckoutTax } from '@/lib/billing/checkoutTaxPresentation';
import { presentResellerBuyerTax, presentResellerCommerce } from '@/lib/modules/reseller/tax-presentation';
import { quoteResellerBuyerTax } from '@/lib/modules/reseller/order-tax';

const ROOT = process.cwd();

function read(rel: string): string {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

describe('partner/reseller tax and settlement honesty', () => {
  it('reuses checkout tax presentation for a reseller buyer country', () => {
    const india = presentResellerBuyerTax({ billingCountry: 'IN' });
    const checkoutIndia = presentCheckoutTax({ billingCountry: 'IN' });
    expect(india.taxProfileId).toBe(checkoutIndia.taxProfileId);
    expect(india.taxRate).toBe(checkoutIndia.taxRate);
    expect(india.settlementCurrency).toBe('INR');

    const uae = presentResellerBuyerTax({ billingCountry: 'AE' });
    expect(uae.taxProfileId).toBe('VAT_AE');
    expect(uae.taxRate).toBe(0.05);
    expect(uae.settlementCurrency).toBe('INR');
    expect(uae.invoiceNote).toMatch(/Automated foreign remittance is not shipped/);
  });

  it('does not quote a flat 18% GST from reseller jurisdiction alone', () => {
    const indiaOffice = presentResellerCommerce({
      jurisdiction: 'IN',
      gst_number: '27AAAAA0000A1Z5',
      tax_id: '27AAAAA0000A1Z5',
    });
    const uaeOffice = presentResellerCommerce({
      jurisdiction: 'AE',
      gst_number: null,
      tax_id: 'TRN12345',
    });
    expect(indiaOffice.gstRate).toBe(0);
    expect(uaeOffice.gstRate).toBe(0);
    expect(indiaOffice.settlementCurrency).toBe('INR');
    expect(uaeOffice.settlementCurrency).toBe('INR');
    expect(`${indiaOffice.invoiceNote} ${indiaOffice.limits.join(' ')}`).not.toMatch(/India invoices use GST 18%/);
    expect(`${uaeOffice.invoiceNote} ${uaeOffice.limits.join(' ')}`).not.toMatch(/USD|EUR|AED|multi-currency settlement is shipped/i);
    expect(indiaOffice.limits.join(' ')).toMatch(/Automatic bank transfer is not shipped/);
  });

  it('quotes India B2C GST only when the buyer country is India', () => {
    const india = quoteResellerBuyerTax(1000, { billingCountry: 'IN' });
    const uae = quoteResellerBuyerTax(1000, { billingCountry: 'AE' });
    expect(india.taxRate).toBe(0.18);
    expect(india.taxInr).toBe(180);
    expect(uae.taxRate).toBe(0.05);
    expect(uae.taxInr).toBe(50);
    expect(uae.totalInr).toBe(1050);
  });

  it('keeps partner and reseller surfaces off invented GST, FX settlement, and auto payouts', () => {
    const files = [
      'lib/modules/reseller/tax-presentation.ts',
      'lib/modules/reseller/order-tax.ts',
      'lib/modules/reseller/catalog.ts',
      'components/reseller/ResellerConsole.tsx',
      'components/reseller/ResellerStorefrontDesk.tsx',
      'components/reseller/ResellerStorefrontCatalog.tsx',
      'app/(marketing)/partners/page.tsx',
      'app/(vaulthost)/vaulthost/reseller/page.tsx',
      'app/(marketing)/docs/partner/page.tsx',
      'app/(vaulthost)/vaulthost/partner-api/page.tsx',
      'components/partners/apply-form.tsx',
    ];
    const blob = files.map(read).join('\n');
    expect(blob).toMatch(/buyer billing country/);
    expect(blob).toMatch(/Settlement stays INR|settlementCurrency: 'INR'|Settlement stays INR/);
    expect(blob).not.toMatch(/India invoices use GST 18%/);
    expect(blob).not.toMatch(/GST is extra at checkout/);
    expect(blob).not.toMatch(/registry list prices plus GST/);
    expect(blob).not.toMatch(/automatic bank transfer is shipped/i);
    expect(read('components/reseller/ResellerConsole.tsx')).toMatch(/presentResellerBuyerTax/);
    expect(read('components/reseller/ResellerConsole.tsx')).not.toMatch(/from 'next\/headers'/);
    expect(read('components/reseller/ResellerConsole.tsx')).not.toMatch(/lib\/supabase\/server/);
    expect(read('components/reseller/ResellerStorefrontCatalog.tsx')).toMatch(/registry list prices in INR/);
    expect(read('components/reseller/ResellerStorefrontDesk.tsx')).toMatch(/Checkout stays on VaultHost/);
    expect(read('components/reseller/ResellerStorefrontCatalog.tsx')).toMatch(/Checkout stays on VaultHost/);
    expect(read('lib/modules/reseller/order-tax.ts')).toMatch(/presentCheckoutTax/);
  });
});
