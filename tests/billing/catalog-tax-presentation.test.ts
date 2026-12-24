import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
  CHECKOUT_DEFAULT_COUNTRY,
  catalogPriceWithBuyerTaxPaise,
  exportCatalogGstLabel,
  indiaCatalogGstLabel,
  presentCatalogTax,
} from '@/lib/billing/catalogTaxPresentation';
import { presentCheckoutTax } from '@/lib/billing/checkoutTaxPresentation';
import { getPriceWithGST } from '@/lib/pricing/registry';
import { getPlan } from '@/lib/platform/plan-registry';
import { TAX_PROFILES } from '@/lib/billing/taxProfiles';

const CATALOG_SOURCES = [
  'lib/billing/catalogTaxPresentation.ts',
  'lib/pricing/types.ts',
  'lib/pricing/registry.ts',
  'lib/hosting-types.ts',
  'app/(vaulthost)/vaulthost/pricing/page.tsx',
  'app/(vaulthost)/vaulthost/pricing/pricing-client.tsx',
  'app/(vaulthost)/vaulthost/pricing/layout.tsx',
  'app/(vaulthost)/vaulthost/compare/page.tsx',
  'app/(vaulthost)/vaulthost/vaulthost-home-content.tsx',
  'app/(vaulthost)/vaulthost/cloud/cloud-content.tsx',
  'components/hosting/cloud-calculator.tsx',
  'components/hosting/ProductPricingSection.tsx',
  'app/(vaulthost)/vaulthost/vps/page.tsx',
  'app/(vaulthost)/vaulthost/shared/page.tsx',
  'app/(vaulthost)/vaulthost/wordpress/page.tsx',
  'app/(vaulthost)/vaulthost/dedicated/page.tsx',
  'app/(vaulthost)/vaulthost/email/page.tsx',
  'app/(vaulthost)/vaulthost/email-routing/page.tsx',
  'app/(vaulthost)/vaulthost/email/workspace/page.tsx',
  'app/(vaulthost)/vaulthost/email/titan/page.tsx',
  'app/(vaulthost)/vaulthost/domains/page.tsx',
  'app/(vaulthost)/vaulthost/services/page.tsx',
  'app/(vaulthost)/vaulthost/website-builder/page.tsx',
  'app/(vaulthost)/vaulthost/addons/website-builder/page.tsx',
  'app/(vaulthost)/vaulthost/addons/page.tsx',
  'app/(vaulthost)/vaulthost/addons/cdn/page.tsx',
  'app/(vaulthost)/vaulthost/addons/object-storage/page.tsx',
  'app/(vaulthost)/vaulthost/addons/backups/page.tsx',
  'app/(vaulthost)/vaulthost/backup/page.tsx',
  'app/(vaulthost)/vaulthost/retainers/page.tsx',
  'app/(vaulthost)/vaulthost/cdn/page.tsx',
  'app/(vaulthost)/vaulthost/waf/page.tsx',
  'app/(vaulthost)/vaulthost/onion/page.tsx',
  'app/(vaulthost)/vaulthost/security/page.tsx',
  'app/(vaulthost)/vaulthost/bot-management/page.tsx',
  'app/(vaulthost)/vaulthost/zero-trust/page.tsx',
  'app/(vaulthost)/vaulthost/load-balancer/page.tsx',
  'app/(vaulthost)/vaulthost/managed-databases/page.tsx',
  'app/(vaulthost)/vaulthost/managed-supabase/page.tsx',
  'app/(vaulthost)/vaulthost/migration/page.tsx',
  'app/(vaulthost)/vaulthost/edge/page.tsx',
  'app/(vaulthost)/vaulthost/data-centers/page.tsx',
  'app/(vaulthost)/vaulthost/ddos/page.tsx',
  'app/(vaulthost)/vaulthost/ssl/page.tsx',
  'app/(vaulthost)/vaulthost/serverless/page.tsx',
  'app/(vaulthost)/vaulthost/ci-cd/page.tsx',
  'app/(vaulthost)/vaulthost/vaultgit/page.tsx',
  'app/(vaulthost)/vaulthost/vaultautomation/page.tsx',
  'app/(vaulthost)/vaulthost/vaultchat/page.tsx',
  'app/(vaulthost)/vaulthost/ai-pipelines/page.tsx',
  'app/(vaulthost)/vaulthost/ai-ops/page.tsx',
  'app/(vaulthost)/vaulthost/monitoring/page.tsx',
  'components/hosting/vault-analytics-landing.tsx',
  'app/(vaulthost)/vaulthost/deal-room/page.tsx',
  'app/(vaulthost)/vaulthost/images/page.tsx',
  'app/(vaulthost)/vaulthost/stream/page.tsx',
  'app/(vaulthost)/vaulthost/vectorize/page.tsx',
  'lib/content/kb-steps.ts',
  'lib/content/kb-articles.ts',
  'lib/seo/service-catalog.ts',
  'lib/data/service-deep.ts',
].map((rel) => resolve(process.cwd(), rel));

function read(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('catalog GST_RATE honesty', () => {
  it('keeps catalog list prices on registry paise and applies India GST only on the India profile', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const listPaise = Number(plan!.price_monthly_paise);
    const india = presentCatalogTax({ billingCountry: 'IN' });
    const checkoutIndia = presentCheckoutTax({ billingCountry: 'IN' });

    expect(india.taxProfileId).toBe(checkoutIndia.taxProfileId);
    expect(india.taxRate).toBe(TAX_PROFILES.IN_B2C.rate);
    expect(india.taxRate).toBe(0.18);
    expect(catalogPriceWithBuyerTaxPaise(listPaise, 'IN')).toBe(
      Math.round(listPaise * (1 + india.taxRate))
    );
    expect(getPriceWithGST(listPaise, 'IN')).toBe(catalogPriceWithBuyerTaxPaise(listPaise, 'IN'));
    expect(indiaCatalogGstLabel()).toBe(TAX_PROFILES.IN_B2C.label);
    expect(indiaCatalogGstLabel()).toMatch(/India B2C/);
  });

  it('quotes destination VAT for a non-India buyer on the same registry list price', () => {
    const plan = getPlan('vps-standard');
    expect(plan).toBeTruthy();
    const listPaise = Number(plan!.price_monthly_paise);
    const uae = presentCatalogTax({ billingCountry: 'AE' });
    const checkoutExport = presentCheckoutTax({ billingCountry: 'AE' });

    expect(uae.taxProfileId).toBe(checkoutExport.taxProfileId);
    expect(uae.taxProfileId).toBe('VAT_AE');
    expect(uae.taxRate).toBe(0.05);
    expect(catalogPriceWithBuyerTaxPaise(listPaise, 'AE')).toBe(Math.round(listPaise * 1.05));
    expect(getPriceWithGST(listPaise, 'AE')).toBe(catalogPriceWithBuyerTaxPaise(listPaise, 'AE'));
    expect(exportCatalogGstLabel()).toBe(TAX_PROFILES.EXPORT_SERVICES.label);
    expect(uae.invoiceNote).toMatch(/Automated foreign remittance is not shipped/);
    expect(uae.settlementCurrency).toBe('INR');
    expect(uae.chargeCurrency).toBe('AED');
  });

  it('defaults a missing buyer country to the documented checkout default IN', () => {
    const missing = presentCatalogTax({});
    const india = presentCatalogTax({ billingCountry: 'IN' });
    const plan = getPlan('vps-standard');
    const listPaise = Number(plan!.price_monthly_paise);

    expect(CHECKOUT_DEFAULT_COUNTRY).toBe('IN');
    expect(missing.billingCountry).toBe('IN');
    expect(missing.taxProfileId).toBe(india.taxProfileId);
    expect(missing.taxRate).toBe(india.taxRate);
    expect(getPriceWithGST(listPaise)).toBe(getPriceWithGST(listPaise, 'IN'));
  });

  it('does not quote India 18% GST as the catalog tax for every buyer', () => {
    const blob = CATALOG_SOURCES.map((file) => readFileSync(file, 'utf8')).join('\n');
    expect(CATALOG_TAX_STAT_LABEL).toBe('Tax follows buyer country');
    expect(CATALOG_TAX_CARD_NOTE).toMatch(/buyer country/i);
    expect(CATALOG_TAX_NOTE).toMatch(/Non-India buyers use the destination VAT, GST, or sales-tax snapshot/);
    expect(CATALOG_TAX_NOTE).toMatch(/checkout default IN/);
    expect(CATALOG_TAX_NOTE).toMatch(/Books stay INR/);
    expect(blob).not.toMatch(/GST_RATE/);
    expect(blob).not.toMatch(/GST_RATE_PERCENT/);
    expect(blob).not.toMatch(/India B2C \(GST 18%\) at checkout/);
    expect(read('app/(vaulthost)/vaulthost/pricing/page.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/compare/page.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/vaulthost-home-content.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/cloud/cloud-content.tsx')).toMatch(/CATALOG_TAX_STAT_LABEL/);
    expect(read('app/(vaulthost)/vaulthost/pricing/pricing-client.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(read('components/hosting/cloud-calculator.tsx')).toMatch(/CATALOG_TAX_CARD_NOTE/);
    for (const rel of [
      'app/(vaulthost)/vaulthost/vps/page.tsx',
      'app/(vaulthost)/vaulthost/shared/page.tsx',
      'app/(vaulthost)/vaulthost/wordpress/page.tsx',
      'app/(vaulthost)/vaulthost/dedicated/page.tsx',
      'app/(vaulthost)/vaulthost/email/page.tsx',
      'app/(vaulthost)/vaulthost/email-routing/page.tsx',
      'app/(vaulthost)/vaulthost/email/workspace/page.tsx',
      'app/(vaulthost)/vaulthost/email/titan/page.tsx',
      'app/(vaulthost)/vaulthost/domains/page.tsx',
      'app/(vaulthost)/vaulthost/services/page.tsx',
      'app/(vaulthost)/vaulthost/website-builder/page.tsx',
      'app/(vaulthost)/vaulthost/addons/website-builder/page.tsx',
      'app/(vaulthost)/vaulthost/addons/page.tsx',
      'app/(vaulthost)/vaulthost/addons/cdn/page.tsx',
      'app/(vaulthost)/vaulthost/addons/object-storage/page.tsx',
      'app/(vaulthost)/vaulthost/addons/backups/page.tsx',
      'app/(vaulthost)/vaulthost/backup/page.tsx',
      'app/(vaulthost)/vaulthost/retainers/page.tsx',
      'app/(vaulthost)/vaulthost/cdn/page.tsx',
      'app/(vaulthost)/vaulthost/waf/page.tsx',
      'app/(vaulthost)/vaulthost/onion/page.tsx',
      'app/(vaulthost)/vaulthost/security/page.tsx',
      'app/(vaulthost)/vaulthost/bot-management/page.tsx',
      'app/(vaulthost)/vaulthost/zero-trust/page.tsx',
      'app/(vaulthost)/vaulthost/load-balancer/page.tsx',
      'app/(vaulthost)/vaulthost/managed-databases/page.tsx',
      'app/(vaulthost)/vaulthost/managed-supabase/page.tsx',
      'app/(vaulthost)/vaulthost/migration/page.tsx',
      'app/(vaulthost)/vaulthost/edge/page.tsx',
      'app/(vaulthost)/vaulthost/data-centers/page.tsx',
      'app/(vaulthost)/vaulthost/ddos/page.tsx',
      'app/(vaulthost)/vaulthost/ssl/page.tsx',
      'app/(vaulthost)/vaulthost/serverless/page.tsx',
      'app/(vaulthost)/vaulthost/ci-cd/page.tsx',
      'app/(vaulthost)/vaulthost/vaultgit/page.tsx',
      'app/(vaulthost)/vaulthost/vaultautomation/page.tsx',
      'app/(vaulthost)/vaulthost/vaultchat/page.tsx',
      'app/(vaulthost)/vaulthost/ai-pipelines/page.tsx',
      'app/(vaulthost)/vaulthost/ai-ops/page.tsx',
      'app/(vaulthost)/vaulthost/monitoring/page.tsx',
      'components/hosting/vault-analytics-landing.tsx',
      'app/(vaulthost)/vaulthost/deal-room/page.tsx',
      'app/(vaulthost)/vaulthost/images/page.tsx',
      'app/(vaulthost)/vaulthost/stream/page.tsx',
      'app/(vaulthost)/vaulthost/vectorize/page.tsx',
      'lib/content/kb-steps.ts',
      'lib/content/kb-articles.ts',
      'lib/seo/service-catalog.ts',
      'lib/data/service-deep.ts',
    ]) {
      const source = read(rel);
      expect(source, rel).toMatch(/CATALOG_TAX_CARD_NOTE|CATALOG_TAX_NOTE|CATALOG_TAX_STAT_LABEL/);
      expect(source, rel).not.toMatch(/GST extra/i);
      expect(source, rel).not.toMatch(/GST is extra/i);
      expect(source, rel).not.toMatch(/before GST/i);
      expect(source, rel).not.toMatch(/GST at checkout/i);
    }
    expect(read('lib/seo/service-catalog.ts')).not.toMatch(/Checkout is INR plus GST/i);
    expect(read('lib/data/service-deep.ts')).not.toMatch(/Checkout is INR plus GST/i);
    expect(read('lib/data/service-deep.ts')).toMatch(/GST portals/);
  });

  it('keeps catalog tax presentation off next/headers and lib/supabase/server', () => {
    const helper = read('lib/billing/catalogTaxPresentation.ts');
    const client = read('app/(vaulthost)/vaulthost/pricing/pricing-client.tsx');
    const calculator = read('components/hosting/cloud-calculator.tsx');
    const section = read('components/hosting/ProductPricingSection.tsx');
    const domains = read('app/(vaulthost)/vaulthost/domains/page.tsx');
    expect(helper).toMatch(/presentCheckoutTax/);
    expect(helper).not.toMatch(/next\/headers/);
    expect(helper).not.toMatch(/lib\/supabase\/server/);
    expect(client).not.toMatch(/next\/headers/);
    expect(client).not.toMatch(/lib\/supabase\/server/);
    expect(calculator).not.toMatch(/next\/headers/);
    expect(section).not.toMatch(/next\/headers/);
    expect(domains).toMatch(/CATALOG_TAX_CARD_NOTE/);
    expect(domains).not.toMatch(/next\/headers/);
    expect(domains).not.toMatch(/lib\/supabase\/server/);
    for (const rel of [
      'app/(vaulthost)/vaulthost/addons/page.tsx',
      'app/(vaulthost)/vaulthost/backup/page.tsx',
      'app/(vaulthost)/vaulthost/retainers/page.tsx',
      'app/(vaulthost)/vaulthost/cdn/page.tsx',
      'app/(vaulthost)/vaulthost/waf/page.tsx',
      'app/(vaulthost)/vaulthost/onion/page.tsx',
      'app/(vaulthost)/vaulthost/security/page.tsx',
      'app/(vaulthost)/vaulthost/bot-management/page.tsx',
      'app/(vaulthost)/vaulthost/zero-trust/page.tsx',
      'app/(vaulthost)/vaulthost/load-balancer/page.tsx',
      'app/(vaulthost)/vaulthost/managed-databases/page.tsx',
      'app/(vaulthost)/vaulthost/managed-supabase/page.tsx',
      'app/(vaulthost)/vaulthost/migration/page.tsx',
      'app/(vaulthost)/vaulthost/edge/page.tsx',
      'app/(vaulthost)/vaulthost/data-centers/page.tsx',
      'app/(vaulthost)/vaulthost/ddos/page.tsx',
      'app/(vaulthost)/vaulthost/ssl/page.tsx',
      'app/(vaulthost)/vaulthost/serverless/page.tsx',
      'app/(vaulthost)/vaulthost/ci-cd/page.tsx',
      'app/(vaulthost)/vaulthost/vaultgit/page.tsx',
      'app/(vaulthost)/vaulthost/vaultautomation/page.tsx',
      'app/(vaulthost)/vaulthost/vaultchat/page.tsx',
      'app/(vaulthost)/vaulthost/ai-pipelines/page.tsx',
      'app/(vaulthost)/vaulthost/ai-ops/page.tsx',
      'app/(vaulthost)/vaulthost/monitoring/page.tsx',
      'components/hosting/vault-analytics-landing.tsx',
      'app/(vaulthost)/vaulthost/deal-room/page.tsx',
      'app/(vaulthost)/vaulthost/images/page.tsx',
      'app/(vaulthost)/vaulthost/stream/page.tsx',
      'app/(vaulthost)/vaulthost/vectorize/page.tsx',
      'lib/content/kb-steps.ts',
      'lib/content/kb-articles.ts',
      'lib/seo/service-catalog.ts',
      'lib/data/service-deep.ts',
    ]) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/next\/headers/);
      expect(source, rel).not.toMatch(/lib\/supabase\/server/);
    }
  });
});
