import { describe, expect, it } from 'vitest';
import {
  kindsForProgram,
  partnerMaySetOpsStatus,
  partnerOpsDeskOpen,
  validatePartnerOpsCreate,
} from '@/lib/partners/ops';

describe('partner operations desk', () => {
  it('keeps reseller office authorization separate from infra/delivery approval', () => {
    expect(partnerOpsDeskOpen({ program: 'reseller', status: 'approved', resellerStatus: null })).toBe(false);
    expect(partnerOpsDeskOpen({ program: 'reseller', status: 'approved', resellerStatus: 'active' })).toBe(true);
    expect(partnerOpsDeskOpen({ program: 'infra', status: 'approved' })).toBe(true);
    expect(partnerOpsDeskOpen({ program: 'delivery', status: 'pending' })).toBe(false);
    expect(partnerOpsDeskOpen({ program: 'infra', status: 'rejected' })).toBe(false);
  });

  it('limits work-item kinds by program and validates copy length', () => {
    expect(kindsForProgram('infra')).toContain('capacity_update');
    expect(kindsForProgram('delivery')).not.toContain('capacity_update');
    expect(
      validatePartnerOpsCreate({
        program: 'infra',
        kind: 'capacity_update',
        title: 'Mumbai rack',
        body: 'Two additional hypervisor hosts documented for staff review.',
        region: 'IN-West',
      }).ok
    ).toBe(true);
    expect(
      validatePartnerOpsCreate({
        program: 'delivery',
        kind: 'capacity_update',
        title: 'Nope',
        body: 'This kind is not available on the delivery desk.',
      }).ok
    ).toBe(false);
    expect(partnerMaySetOpsStatus('in_progress')).toBe(false);
    expect(partnerMaySetOpsStatus('closed')).toBe(true);
  });
});
