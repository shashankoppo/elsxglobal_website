import { describe, expect, it } from 'vitest';
import { mergeAccessRates } from '@/lib/access/rates';
import { canPerformAdminAction, hasAdminPermission } from '@/lib/billing/adminPrivilege';

describe('master access and rate merge', () => {
  it('lets only master escalate roles and edit access rates', () => {
    expect(hasAdminPermission('master', 'admin.superuser')).toBe(true);
    expect(hasAdminPermission('billing_admin', 'admin.superuser')).toBe(false);
    expect(canPerformAdminAction('master', 'set-admin-role')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'set-admin-role')).toBe(false);
    expect(canPerformAdminAction('billing_admin', 'save-access-rate')).toBe(false);
    expect(canPerformAdminAction('master', 'save-access-rate')).toBe(true);
  });

  it('applies user overrides after role, plan, and global', () => {
    const merged = mergeAccessRates(
      [
        { scope: 'global', scope_key: '*', checkout_rpm: 8, payment_rpm: 20, api_rpm: 60, seat_limit: 25, usage_cap_paise: null },
        { scope: 'plan', scope_key: 'vps-standard', checkout_rpm: 4, payment_rpm: null, api_rpm: null, seat_limit: 10, usage_cap_paise: null },
        { scope: 'user', scope_key: 'user-1', checkout_rpm: 2, payment_rpm: null, api_rpm: 10, seat_limit: null, usage_cap_paise: 500000 },
      ],
      { userId: 'user-1', planId: 'vps-standard', role: 'customer' }
    );
    expect(merged.checkoutRpm).toBe(2);
    expect(merged.apiRpm).toBe(10);
    expect(merged.seatLimit).toBe(10);
    expect(merged.usageCapPaise).toBe(500000);
  });
});
