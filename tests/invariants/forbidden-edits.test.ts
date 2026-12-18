/**
 * Forbidden-edits invariant — NO git diff parsing (breaks on shallow clones).
 * Imports runtime/config exports and asserts snapshotted baseline values.
 * No network calls.
 */
import { describe, expect, it } from 'vitest';
import { CONTACT } from '@/lib/contact';
import { OFFICE_REGISTRY, listOffices } from '@/lib/locations/registry';
import {
  ODOO_MARKETING_CONFIG,
  ODOO_MARKETING_HOST,
} from '@/lib/integrations/odoo-marketing-host';

/**
 * Baseline snapshot recorded from the repo at Wave 0.1 (2026-03).
 * Source of truth files:
 *   - lib/locations/registry.ts → OFFICE_REGISTRY[*].addressLines
 *   - lib/contact.ts → CONTACT.company.legal
 *   - lib/integrations/odoo-marketing-host.ts → ODOO_MARKETING_*
 */
const OFFICE_ADDRESS_BASELINE: Record<string, string[]> = {
  mumbai: [
    'EvolucentSphere Pvt. Ltd.',
    'Bandra-Kurla / Lower Parel corridor',
    'Mumbai, Maharashtra, India',
  ],
  pune: [
    'EvolucentSphere Pvt. Ltd.',
    'Hinjawadi / Baner engineering corridor',
    'Pune, Maharashtra, India',
  ],
  bangalore: [
    'EvolucentSphere Pvt. Ltd.',
    'Koramangala / Outer Ring Road corridor',
    'Bengaluru, Karnataka, India',
  ],
  gurgaon: [
    'EvolucentSphere Pvt. Ltd.',
    'Cyber City / Golf Course Road corridor',
    'Gurugram, Haryana, India',
  ],
  dubai: [
    'EvolucentSphere Pvt. Ltd.',
    'Dubai Internet City / Knowledge Park corridor',
    'Dubai, United Arab Emirates',
  ],
  singapore: [
    'EvolucentSphere Pvt. Ltd.',
    'APAC partner / advisory coverage',
    'Singapore',
  ],
};

describe('invariant: forbidden edits (addresses + Odoo marketing host)', () => {
  it('CONTACT.company.legal is present and unchanged', () => {
    expect(CONTACT.company.legal).toBe('EvolucentSphere Pvt. Ltd.');
  });

  it('every office addressLines matches Wave 0 baseline snapshot', () => {
    for (const [id, expected] of Object.entries(OFFICE_ADDRESS_BASELINE)) {
      const office = OFFICE_REGISTRY[id];
      expect(office, `office ${id} missing from OFFICE_REGISTRY`).toBeTruthy();
      expect(office.addressLines).toEqual(expected);
    }
    expect(listOffices().length).toBeGreaterThanOrEqual(6);
  });

  it('digitalmarketing.elsxglobal.com Odoo configuration export is present and unchanged', () => {
    expect(ODOO_MARKETING_HOST).toBe('digitalmarketing.elsxglobal.com');
    expect(ODOO_MARKETING_CONFIG.host).toBe('digitalmarketing.elsxglobal.com');
    expect(ODOO_MARKETING_CONFIG.origin).toBe('https://digitalmarketing.elsxglobal.com');
  });
});
