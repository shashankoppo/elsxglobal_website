/**
 * Destination tax and charge-currency registry.
 * Catalog list prices stay INR paise. Buyer country selects tax + charge currency.
 * Rates are a documented standard-rate snapshot, not a live tax authority feed.
 * Automated foreign VAT / US sales-tax remittance is not shipped.
 */

export const TAX_RATE_SNAPSHOT_AS_OF = '2026-12-16';

export type DestinationTaxKind = 'gst' | 'vat' | 'sales_tax' | 'none';

export type CountryTaxRule = {
  country: string;
  label: string;
  kind: DestinationTaxKind;
  rate: number;
  currency: string;
  requiresRegion?: boolean;
};

/** ISO-2 billing countries offered at checkout. */
export const BILLING_COUNTRIES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'IN', label: 'India' },
  { id: 'AE', label: 'United Arab Emirates' },
  { id: 'AU', label: 'Australia' },
  { id: 'AT', label: 'Austria' },
  { id: 'BE', label: 'Belgium' },
  { id: 'BR', label: 'Brazil' },
  { id: 'CA', label: 'Canada' },
  { id: 'CH', label: 'Switzerland' },
  { id: 'CN', label: 'China' },
  { id: 'DE', label: 'Germany' },
  { id: 'DK', label: 'Denmark' },
  { id: 'ES', label: 'Spain' },
  { id: 'FI', label: 'Finland' },
  { id: 'FR', label: 'France' },
  { id: 'GB', label: 'United Kingdom' },
  { id: 'HK', label: 'Hong Kong' },
  { id: 'ID', label: 'Indonesia' },
  { id: 'IE', label: 'Ireland' },
  { id: 'IT', label: 'Italy' },
  { id: 'JP', label: 'Japan' },
  { id: 'KR', label: 'South Korea' },
  { id: 'MX', label: 'Mexico' },
  { id: 'MY', label: 'Malaysia' },
  { id: 'NL', label: 'Netherlands' },
  { id: 'NO', label: 'Norway' },
  { id: 'NZ', label: 'New Zealand' },
  { id: 'PH', label: 'Philippines' },
  { id: 'PL', label: 'Poland' },
  { id: 'PT', label: 'Portugal' },
  { id: 'SA', label: 'Saudi Arabia' },
  { id: 'SE', label: 'Sweden' },
  { id: 'SG', label: 'Singapore' },
  { id: 'TH', label: 'Thailand' },
  { id: 'US', label: 'United States' },
  { id: 'VN', label: 'Vietnam' },
  { id: 'ZA', label: 'South Africa' },
];

const RULES: Record<string, CountryTaxRule> = {
  IN: { country: 'IN', label: 'India GST', kind: 'gst', rate: 0.18, currency: 'INR' },
  AE: { country: 'AE', label: 'UAE VAT', kind: 'vat', rate: 0.05, currency: 'AED' },
  AU: { country: 'AU', label: 'Australia GST', kind: 'gst', rate: 0.1, currency: 'AUD' },
  AT: { country: 'AT', label: 'Austria VAT', kind: 'vat', rate: 0.2, currency: 'EUR' },
  BE: { country: 'BE', label: 'Belgium VAT', kind: 'vat', rate: 0.21, currency: 'EUR' },
  BR: { country: 'BR', label: 'Brazil ICMS snapshot', kind: 'vat', rate: 0.17, currency: 'BRL' },
  CA: { country: 'CA', label: 'Canada GST', kind: 'gst', rate: 0.05, currency: 'CAD', requiresRegion: true },
  CH: { country: 'CH', label: 'Switzerland VAT', kind: 'vat', rate: 0.081, currency: 'CHF' },
  CN: { country: 'CN', label: 'China VAT', kind: 'vat', rate: 0.13, currency: 'CNY' },
  DE: { country: 'DE', label: 'Germany VAT', kind: 'vat', rate: 0.19, currency: 'EUR' },
  DK: { country: 'DK', label: 'Denmark VAT', kind: 'vat', rate: 0.25, currency: 'DKK' },
  ES: { country: 'ES', label: 'Spain VAT', kind: 'vat', rate: 0.21, currency: 'EUR' },
  FI: { country: 'FI', label: 'Finland VAT', kind: 'vat', rate: 0.255, currency: 'EUR' },
  FR: { country: 'FR', label: 'France VAT', kind: 'vat', rate: 0.2, currency: 'EUR' },
  GB: { country: 'GB', label: 'UK VAT', kind: 'vat', rate: 0.2, currency: 'GBP' },
  HK: { country: 'HK', label: 'Hong Kong (no GST/VAT)', kind: 'none', rate: 0, currency: 'HKD' },
  ID: { country: 'ID', label: 'Indonesia VAT', kind: 'vat', rate: 0.11, currency: 'IDR' },
  IE: { country: 'IE', label: 'Ireland VAT', kind: 'vat', rate: 0.23, currency: 'EUR' },
  IT: { country: 'IT', label: 'Italy VAT', kind: 'vat', rate: 0.22, currency: 'EUR' },
  JP: { country: 'JP', label: 'Japan consumption tax', kind: 'vat', rate: 0.1, currency: 'JPY' },
  KR: { country: 'KR', label: 'South Korea VAT', kind: 'vat', rate: 0.1, currency: 'KRW' },
  MX: { country: 'MX', label: 'Mexico VAT', kind: 'vat', rate: 0.16, currency: 'MXN' },
  MY: { country: 'MY', label: 'Malaysia SST', kind: 'sales_tax', rate: 0.08, currency: 'MYR' },
  NL: { country: 'NL', label: 'Netherlands VAT', kind: 'vat', rate: 0.21, currency: 'EUR' },
  NO: { country: 'NO', label: 'Norway VAT', kind: 'vat', rate: 0.25, currency: 'NOK' },
  NZ: { country: 'NZ', label: 'New Zealand GST', kind: 'gst', rate: 0.15, currency: 'NZD' },
  PH: { country: 'PH', label: 'Philippines VAT', kind: 'vat', rate: 0.12, currency: 'PHP' },
  PL: { country: 'PL', label: 'Poland VAT', kind: 'vat', rate: 0.23, currency: 'PLN' },
  PT: { country: 'PT', label: 'Portugal VAT', kind: 'vat', rate: 0.23, currency: 'EUR' },
  SA: { country: 'SA', label: 'Saudi VAT', kind: 'vat', rate: 0.15, currency: 'SAR' },
  SE: { country: 'SE', label: 'Sweden VAT', kind: 'vat', rate: 0.25, currency: 'SEK' },
  SG: { country: 'SG', label: 'Singapore GST', kind: 'gst', rate: 0.09, currency: 'SGD' },
  TH: { country: 'TH', label: 'Thailand VAT', kind: 'vat', rate: 0.07, currency: 'THB' },
  US: { country: 'US', label: 'US sales tax', kind: 'sales_tax', rate: 0, currency: 'USD', requiresRegion: true },
  VN: { country: 'VN', label: 'Vietnam VAT', kind: 'vat', rate: 0.1, currency: 'VND' },
  ZA: { country: 'ZA', label: 'South Africa VAT', kind: 'vat', rate: 0.15, currency: 'ZAR' },
};

/**
 * US combined state + average local snapshot (asOf 2026-12-16).
 * Not rooftop-accurate district tax. Used so checkout does not under-collect.
 */
export const US_STATE_SALES_TAX: Record<string, number> = {
  AL: 0.0922, AK: 0.0176, AZ: 0.084, AR: 0.0947, CA: 0.0882, CO: 0.0777, CT: 0.0635, DE: 0,
  DC: 0.06, FL: 0.0702, GA: 0.0735, HI: 0.0444, ID: 0.0602, IL: 0.0882, IN: 0.07, IA: 0.0694,
  KS: 0.087, KY: 0.06, LA: 0.0955, ME: 0.055, MD: 0.06, MA: 0.0625, MI: 0.06, MN: 0.0749,
  MS: 0.0707, MO: 0.0825, MT: 0, NE: 0.0694, NV: 0.0823, NH: 0, NJ: 0.066, NM: 0.0767,
  NY: 0.0852, NC: 0.0698, ND: 0.0696, OH: 0.0724, OK: 0.0895, OR: 0, PA: 0.0634, RI: 0.07,
  SC: 0.0746, SD: 0.064, TN: 0.0955, TX: 0.082, UT: 0.0719, VT: 0.0624, VA: 0.0575, WA: 0.0929,
  WV: 0.0652, WI: 0.0543, WY: 0.0536,
};

export const US_STATE_OPTIONS = Object.keys(US_STATE_SALES_TAX).sort();

/** Canada combined GST/HST/PST/QST snapshot by province (asOf 2026-12-16). */
export const CA_PROVINCE_TAX: Record<string, number> = {
  AB: 0.05, BC: 0.12, MB: 0.12, NB: 0.15, NL: 0.15, NS: 0.14, NT: 0.05, NU: 0.05,
  ON: 0.13, PE: 0.15, QC: 0.14975, SK: 0.11, YT: 0.05,
};

export const CA_PROVINCE_OPTIONS = Object.keys(CA_PROVINCE_TAX).sort();

export function getCountryTaxRule(country: string): CountryTaxRule | null {
  return RULES[country] || null;
}

export function chargeCurrencyForCountry(country: string): string {
  return RULES[country]?.currency || 'USD';
}

export function isListedBillingCountry(country: string): boolean {
  return Boolean(RULES[country]);
}

export function resolveDestinationRate(country: string, region?: string | null): {
  rule: CountryTaxRule;
  rate: number;
  region: string | null;
  regionError: string | null;
} | null {
  const rule = getCountryTaxRule(country);
  if (!rule) return null;
  const regionCode = String(region || '').trim().toUpperCase() || null;
  if (country === 'US') {
    if (!regionCode || US_STATE_SALES_TAX[regionCode] == null) {
      return { rule, rate: 0, region: regionCode, regionError: 'US billing state is required for sales tax.' };
    }
    return { rule, rate: US_STATE_SALES_TAX[regionCode], region: regionCode, regionError: null };
  }
  if (country === 'CA') {
    if (!regionCode || CA_PROVINCE_TAX[regionCode] == null) {
      return { rule, rate: 0, region: regionCode, regionError: 'Canada billing province is required for GST/HST.' };
    }
    return { rule, rate: CA_PROVINCE_TAX[regionCode], region: regionCode, regionError: null };
  }
  return { rule, rate: rule.rate, region: regionCode, regionError: null };
}

export function destinationProfileId(country: string, region?: string | null): string {
  if (country === 'IN') return 'IN_B2C';
  if (country === 'US' && region) return `SALES_US_${region}`;
  if (country === 'CA' && region) return `GST_CA_${region}`;
  const rule = getCountryTaxRule(country);
  if (!rule) return 'UNLISTED_DESTINATION';
  if (rule.kind === 'none') return `NONE_${country}`;
  if (rule.kind === 'gst') return `GST_${country}`;
  if (rule.kind === 'sales_tax') return `SALES_${country}`;
  return `VAT_${country}`;
}
