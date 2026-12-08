import { describe, expect, it } from 'vitest';
import { isValidGstin, normalizeGstin, validateGstin } from '@/lib/billing/gstin';

describe('GSTIN validation (reseller/partner)', () => {
  it('requires GSTIN — not optional for partners', () => {
    const r = validateGstin('');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/required/i);
  });

  it('accepts a well-formed GSTIN', () => {
    const r = validateGstin('27aaacg0182e1z8');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.gstin).toBe('27AAACG0182E1Z8');
    expect(isValidGstin('27AAACG0182E1Z8')).toBe(true);
  });

  it('rejects short or malformed values', () => {
    expect(validateGstin('27AAAC').ok).toBe(false);
    expect(validateGstin('XXAAACG0182E1Z8').ok).toBe(false);
    expect(normalizeGstin(' 27aaacg0182e1z8 ')).toBe('27AAACG0182E1Z8');
  });
});
