/**
 * Customer tax profiles.
 * India GST for IN buyers. Destination VAT/GST/sales tax for listed buyer countries.
 * EXPORT_SERVICES remains for historical invoices that stored that profile.
 * Catalog books stay INR. Charge currency follows the buyer country.
 * Automated foreign remittance is not shipped.
 */

import {
  chargeCurrencyForCountry,
  destinationProfileId,
  getCountryTaxRule,
  resolveDestinationRate,
  TAX_RATE_SNAPSHOT_AS_OF,
} from '@/lib/billing/countryTaxRegistry';

export type TaxProfileId = string;

export type TaxProfile = {
  id: TaxProfileId;
  label: string;
  /** Fraction applied to taxable amount (0.18 = 18% GST). */
  rate: number;
  requiresGstin: boolean;
  settlementCurrency: string;
  invoiceNote: string;
};

const INDIA_NOTE = 'Taxable supply in India — GST 18% applied.';

export const TAX_PROFILES: Record<string, TaxProfile> = {
  IN_B2C: {
    id: 'IN_B2C',
    label: 'India B2C (GST 18%)',
    rate: 0.18,
    requiresGstin: false,
    settlementCurrency: 'INR',
    invoiceNote: INDIA_NOTE,
  },
  IN_B2B: {
    id: 'IN_B2B',
    label: 'India B2B (GST 18% + GSTIN)',
    rate: 0.18,
    requiresGstin: true,
    settlementCurrency: 'INR',
    invoiceNote: 'B2B taxable supply — GST 18% with buyer GSTIN on invoice.',
  },
  EXPORT_SERVICES: {
    id: 'EXPORT_SERVICES',
    label: 'Export of services (0% GST)',
    rate: 0,
    requiresGstin: false,
    settlementCurrency: 'INR',
    invoiceNote:
      'Export of services — 0% GST on invoice. Historical India export profile. Not foreign VAT remittance.',
  },
};

const ISO2 = /^[A-Z]{2}$/;

export function normalizeCountry(raw?: string | null): string {
  const c = String(raw || 'IN').trim().toUpperCase();
  return ISO2.test(c) ? c : 'IN';
}

function destinationProfile(
  country: string,
  region?: string | null
): TaxProfile {
  const resolved = resolveDestinationRate(country, region);
  const currency = chargeCurrencyForCountry(country);
  if (!resolved) {
    return {
      id: 'UNLISTED_DESTINATION',
      label: `Destination tax unlisted (${country})`,
      rate: 0,
      requiresGstin: false,
      settlementCurrency: currency,
      invoiceNote:
        `No standard VAT/GST/sales-tax rate is registered for ${country}. ` +
        `Checkout charges in ${currency} at 0% destination tax. Automated foreign remittance is not shipped. Snapshot ${TAX_RATE_SNAPSHOT_AS_OF}.`,
    };
  }
  const id = destinationProfileId(country, resolved.region);
  const ratePct = Math.round(resolved.rate * 1000) / 10;
  const regionBit = resolved.region ? ` ${resolved.region}` : '';
  return {
    id,
    label: `${resolved.rule.label}${regionBit} (${ratePct}%)`,
    rate: resolved.rate,
    requiresGstin: false,
    settlementCurrency: currency,
    invoiceNote:
      `${resolved.rule.label}${regionBit} ${ratePct}% from the ${TAX_RATE_SNAPSHOT_AS_OF} snapshot. ` +
      'Books stay INR. Charge currency follows the buyer country. Automated foreign remittance is not shipped.',
  };
}

/**
 * Resolve tax profile from billing country + optional GSTIN / explicit profile.
 * Explicit EXPORT_SERVICES stays available for historical invoices.
 * Non-IN checkout uses destination tax, not a blanket 0% export profile.
 */
export function resolveTaxProfile(input: {
  billingCountry?: string | null;
  billingRegion?: string | null;
  gstin?: string | null;
  taxProfile?: string | null;
  /** Historical invoices that stored EXPORT_SERVICES keep that profile. */
  allowHistoricalExport?: boolean;
}): TaxProfile {
  const explicit = String(input.taxProfile || '').toUpperCase();
  if (explicit === 'EXPORT_SERVICES' && input.allowHistoricalExport) {
    return TAX_PROFILES.EXPORT_SERVICES;
  }
  if (explicit === 'IN_B2B' || explicit === 'IN_B2C') {
    const country = normalizeCountry(input.billingCountry);
    if (country === 'IN') return TAX_PROFILES[explicit];
  }
  if (explicit && TAX_PROFILES[explicit] && explicit.startsWith('IN_')) {
    return TAX_PROFILES[explicit];
  }

  const country = normalizeCountry(input.billingCountry);
  if (country === 'IN') {
    const gstin = String(input.gstin || '').trim();
    if (gstin.length >= 15) return TAX_PROFILES.IN_B2B;
    return TAX_PROFILES.IN_B2C;
  }

  const profile = destinationProfile(country, input.billingRegion);
  TAX_PROFILES[profile.id] = profile;
  return profile;
}

export function taxAmountForProfile(taxableInr: number, profile: TaxProfile): number {
  if (profile.rate <= 0) return 0;
  return Math.round(Math.max(0, taxableInr) * profile.rate);
}

export function destinationRegionError(
  billingCountry?: string | null,
  billingRegion?: string | null
): string | null {
  const country = normalizeCountry(billingCountry);
  if (country === 'IN') return null;
  const resolved = resolveDestinationRate(country, billingRegion);
  if (!resolved) return null;
  return resolved.regionError;
}

export function lookupTaxProfile(id?: string | null): TaxProfile | null {
  const key = String(id || '').trim().toUpperCase();
  if (!key) return null;
  if (TAX_PROFILES[key]) return TAX_PROFILES[key];
  return null;
}

export function isIndiaGstProfile(id?: string | null): boolean {
  return id === 'IN_B2C' || id === 'IN_B2B';
}

export { getCountryTaxRule };
