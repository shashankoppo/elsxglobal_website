import { validateGstin, normalizeGstin } from '@/lib/billing/gstin';

export interface PartnerTaxInput {
  jurisdiction: string;
  taxId: string;
}

export type PartnerTaxResult =
  | { ok: true; jurisdiction: string; taxId: string; gstNumber: string | null }
  | { ok: false; error: string };

/**
 * Jurisdiction-aware tax identity.
 * India: GSTIN required. Everywhere else: local tax id (VAT, EIN, ABN, TRN, UEN).
 */
export function validatePartnerTax(input: PartnerTaxInput): PartnerTaxResult {
  const jurisdiction = String(input.jurisdiction || 'IN').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(jurisdiction) && jurisdiction !== 'EU' && jurisdiction !== 'OTHER') {
    return { ok: false, error: 'Select a valid jurisdiction' };
  }

  if (jurisdiction === 'IN') {
    const gst = validateGstin(input.taxId);
    if (!gst.ok) return gst;
    return { ok: true, jurisdiction, taxId: gst.gstin, gstNumber: gst.gstin };
  }

  const taxId = normalizeGstin(input.taxId);
  if (taxId.length < 5 || taxId.length > 32) {
    return {
      ok: false,
      error: 'A local tax identity (5–32 characters) is required outside India',
    };
  }
  if (!/^[A-Z0-9][A-Z0-9\-\/]{4,31}$/.test(taxId)) {
    return { ok: false, error: 'Tax identity may only contain letters, numbers, hyphens, or slashes' };
  }
  return { ok: true, jurisdiction, taxId, gstNumber: null };
}
