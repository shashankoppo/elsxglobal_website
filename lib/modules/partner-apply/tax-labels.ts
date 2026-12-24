/**
 * Jurisdiction tax identity labels already published on /partners.
 * Does not invent foreign VAT remittance or multi-currency settlement.
 */

import { PARTNER_JURISDICTIONS } from '@/lib/partners/programs';

const FIELD_LABELS: Record<string, string> = {
  IN: 'GSTIN',
  AE: 'TRN',
  SG: 'GST / UEN',
  US: 'EIN',
  GB: 'VAT',
  EU: 'VAT',
  AU: 'ABN',
  OTHER: 'Local tax identity',
};

export function normalizePartnerJurisdiction(value: unknown): string {
  return String(value || 'IN').trim().toUpperCase() || 'IN';
}

export function partnerTaxIdentityLabel(jurisdiction: unknown): string {
  const code = normalizePartnerJurisdiction(jurisdiction);
  return FIELD_LABELS[code] || 'Local tax identity';
}

export function partnerTaxFieldLabel(jurisdiction: unknown): string {
  const label = partnerTaxIdentityLabel(jurisdiction);
  return `${label} (required)`;
}

export function partnerJurisdictionOptions(): ReadonlyArray<{ code: string; label: string }> {
  return PARTNER_JURISDICTIONS;
}

export function indiaGstinRequired(jurisdiction: unknown): boolean {
  return normalizePartnerJurisdiction(jurisdiction) === 'IN';
}
