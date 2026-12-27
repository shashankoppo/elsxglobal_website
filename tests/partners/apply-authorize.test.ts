import { describe, expect, it } from 'vitest';
import {
  canStaffAuthorize,
  deskStateCopy,
  deskStateForApplication,
  presentApplyDeskRow,
} from '@/lib/modules/partner-apply/states';
import {
  indiaGstinRequired,
  partnerTaxFieldLabel,
  partnerTaxIdentityLabel,
} from '@/lib/modules/partner-apply/tax-labels';
import {
  PUBLIC_APPLY_INVALID,
  PUBLIC_APPLY_UNAVAILABLE,
  publicApplyClientError,
} from '@/lib/modules/partner-apply/public-errors';
import type { PartnerApplicationRecord } from '@/lib/modules/partner-apply/types';

const BASE: PartnerApplicationRecord = {
  id: 'app-1',
  program: 'reseller',
  company_name: 'Acme Hosting',
  contact_email: 'partner@example.com',
  jurisdiction: 'IN',
  tax_id: '27AAAAA0000A1Z5',
  status: 'pending',
  created_at: '2026-12-24T00:00:00.000Z',
};

describe('partner apply desk states', () => {
  it('keeps pending, approved, authorized, and rejected distinct', () => {
    expect(deskStateForApplication(BASE, null)).toBe('pending');
    expect(deskStateForApplication({ ...BASE, status: 'review' }, null)).toBe('pending');
    expect(deskStateForApplication({ ...BASE, status: 'approved' }, null)).toBe('approved');
    expect(deskStateForApplication({ ...BASE, status: 'rejected' }, null)).toBe('rejected');
    expect(
      deskStateForApplication(
        { ...BASE, status: 'approved' },
        { id: 'r1', status: 'active' }
      )
    ).toBe('authorized');
    expect(deskStateForApplication({ ...BASE, status: 'authorized' }, null)).toBe('authorized');
  });

  it('does not treat approval as office authorization', () => {
    expect(canStaffAuthorize({ program: 'reseller', status: 'pending' })).toBe(false);
    expect(canStaffAuthorize({ program: 'reseller', status: 'approved' })).toBe(true);
    expect(canStaffAuthorize({ program: 'infra', status: 'approved' })).toBe(false);
    expect(deskStateCopy('approved')).toMatch(/separate staff action/i);
    expect(presentApplyDeskRow({ ...BASE, status: 'approved' }, null).officeOpen).toBe(false);
    expect(presentApplyDeskRow({ ...BASE, status: 'approved' }, null).deskOpen).toBe(false);
  });

  it('opens infra and delivery desks after approval without a reseller office', () => {
    const infra = presentApplyDeskRow({ ...BASE, program: 'infra', status: 'approved' }, null);
    expect(infra.officeOpen).toBe(false);
    expect(infra.deskOpen).toBe(true);
    expect(deskStateCopy('approved', 'infra')).toMatch(/does not attach/i);
    const delivery = presentApplyDeskRow({ ...BASE, program: 'delivery', status: 'approved' }, null);
    expect(delivery.deskOpen).toBe(true);
    expect(deskStateCopy('approved', 'delivery')).toMatch(/unsupervised/i);
  });
});

describe('partner tax identity labels', () => {
  it('uses the published jurisdiction labels and requires India GSTIN', () => {
    expect(partnerTaxIdentityLabel('IN')).toBe('GSTIN');
    expect(partnerTaxIdentityLabel('AE')).toBe('TRN');
    expect(partnerTaxIdentityLabel('US')).toBe('EIN');
    expect(partnerTaxIdentityLabel('GB')).toBe('VAT');
    expect(partnerTaxFieldLabel('IN')).toBe('GSTIN (required)');
    expect(indiaGstinRequired('IN')).toBe(true);
    expect(indiaGstinRequired('AE')).toBe(false);
  });
});

describe('public apply errors', () => {
  it('stays generic and does not echo validator internals', () => {
    expect(publicApplyClientError(400)).toBe(PUBLIC_APPLY_INVALID);
    expect(publicApplyClientError(503)).toBe(PUBLIC_APPLY_UNAVAILABLE);
    expect(PUBLIC_APPLY_INVALID).not.toMatch(/GSTIN must|column|PGRST|supabase/i);
  });
});
