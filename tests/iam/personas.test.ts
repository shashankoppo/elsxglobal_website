import { describe, expect, it } from 'vitest';
import { PERSONA_SURFACES } from '@/lib/iam/personas';

describe('persona surfaces', () => {
  it('covers buyer, reseller, partner, investor, viewer, staff, and master', () => {
    const ids = PERSONA_SURFACES.map((p) => p.id);
    expect(ids).toEqual(['buyer', 'reseller', 'partner', 'investor', 'viewer', 'staff', 'master']);
    for (const p of PERSONA_SURFACES) {
      expect(p.can.length).toBeGreaterThan(0);
      expect(p.home.startsWith('/')).toBe(true);
    }
  });
});
