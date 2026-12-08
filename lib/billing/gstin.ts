/**
 * Indian GSTIN validation for reseller / partner / B2B tax identity.
 * Format: 2-digit state + 10-char PAN + entity + Z + checksum (15 chars).
 */

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Normalize user input to canonical GSTIN (uppercase, trimmed). */
export function normalizeGstin(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

/**
 * Validate GSTIN shape for partner/reseller onboarding.
 * Does not call government APIs — structural + length check only.
 */
export function validateGstin(
  value: unknown
): { ok: true; gstin: string } | { ok: false; error: string } {
  const gstin = normalizeGstin(value);
  if (!gstin) {
    return {
      ok: false,
      error: 'GSTIN is required for reseller and partner accounts',
    };
  }
  if (gstin.length !== 15) {
    return { ok: false, error: 'GSTIN must be exactly 15 characters' };
  }
  if (!GSTIN_RE.test(gstin)) {
    return {
      ok: false,
      error: 'Invalid GSTIN format (expected e.g. 27AAACG0182E1Z8)',
    };
  }
  return { ok: true, gstin };
}

export function isValidGstin(value: unknown): boolean {
  return validateGstin(value).ok === true;
}
