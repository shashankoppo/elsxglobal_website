/**
 * Customer tax profiles — India GST primary; export services at 0% GST (INR settlement).
 * Does NOT collect UAE VAT / EU VAT / US sales tax (no second MoR).
 */

export type TaxProfileId = 'IN_B2C' | 'IN_B2B' | 'EXPORT_SERVICES';

export type TaxProfile = {
  id: TaxProfileId;
  label: string;
  /** Fraction applied to taxable amount (0.18 = 18% GST). */
  rate: number;
  requiresGstin: boolean;
  settlementCurrency: 'INR';
  invoiceNote: string;
};

export const TAX_PROFILES: Record<TaxProfileId, TaxProfile> = {
  IN_B2C: {
    id: 'IN_B2C',
    label: 'India B2C (GST 18%)',
    rate: 0.18,
    requiresGstin: false,
    settlementCurrency: 'INR',
    invoiceNote: 'Taxable supply in India — GST 18% applied.',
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
      'Export of services — 0% GST on invoice. Settled in INR via Razorpay. Not foreign VAT remittance.',
  },
};

const ISO2 = /^[A-Z]{2}$/;

export function normalizeCountry(raw?: string | null): string {
  const c = String(raw || 'IN').trim().toUpperCase();
  return ISO2.test(c) ? c : 'IN';
}

/**
 * Resolve tax profile from billing country + optional GSTIN / explicit profile.
 * Non-IN countries → EXPORT_SERVICES (0% GST). India with GSTIN → IN_B2B.
 */
export function resolveTaxProfile(input: {
  billingCountry?: string | null;
  gstin?: string | null;
  taxProfile?: string | null;
}): TaxProfile {
  const explicit = String(input.taxProfile || '').toUpperCase() as TaxProfileId;
  if (explicit && TAX_PROFILES[explicit]) return TAX_PROFILES[explicit];

  const country = normalizeCountry(input.billingCountry);
  if (country !== 'IN') return TAX_PROFILES.EXPORT_SERVICES;

  const gstin = String(input.gstin || '').trim();
  if (gstin.length >= 15) return TAX_PROFILES.IN_B2B;
  return TAX_PROFILES.IN_B2C;
}

export function taxAmountForProfile(taxableInr: number, profile: TaxProfile): number {
  if (profile.rate <= 0) return 0;
  return Math.round(Math.max(0, taxableInr) * profile.rate);
}
