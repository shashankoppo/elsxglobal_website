import { describe, expect, it } from 'vitest';
import { canAccessEntity, customerSelfBinding, pamGrantAllows } from '@/lib/iam/evaluate';
import { PAM_REQUIRED_ACTIONS } from '@/lib/iam/catalog';

describe('IAM entity scope', () => {
  it('lets a customer own only their own record', () => {
    const bindings = [customerSelfBinding('user-1')];
    expect(canAccessEntity(bindings, 'customer', 'user-1', 'entity.billing')).toBe(true);
    expect(canAccessEntity(bindings, 'customer', 'user-2', 'entity.read')).toBe(false);
  });

  it('does not treat a partner viewer as an operator', () => {
    const bindings = [{ entityType: 'partner', entityId: 'p1', role: 'viewer' }];
    expect(canAccessEntity(bindings, 'partner', 'p1', 'entity.read')).toBe(true);
    expect(canAccessEntity(bindings, 'partner', 'p1', 'entity.write')).toBe(false);
  });

  it('ignores expired bindings', () => {
    const bindings = [{
      entityType: 'reseller',
      entityId: 'r1',
      role: 'owner',
      expiresAt: '2020-01-01T00:00:00.000Z',
    }];
    expect(canAccessEntity(bindings, 'reseller', 'r1', 'entity.read')).toBe(false);
  });
});

describe('PAM grants', () => {
  it('requires elevation for destructive staff actions', () => {
    expect(PAM_REQUIRED_ACTIONS.has('refund-order')).toBe(true);
    expect(PAM_REQUIRED_ACTIONS.has('delete-customer-user')).toBe(true);
    expect(PAM_REQUIRED_ACTIONS.has('wallet-credit')).toBe(true);
    expect(PAM_REQUIRED_ACTIONS.has('reveal-service-credentials')).toBe(true);
    expect(PAM_REQUIRED_ACTIONS.has('approve-order')).toBe(false);
  });

  it('accepts only an active unexpired grant for that action', () => {
    const grants = [{
      action: 'refund-order',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }];
    expect(pamGrantAllows(grants, 'refund-order')).toBe(true);
    expect(pamGrantAllows(grants, 'delete-node')).toBe(false);
    expect(pamGrantAllows([{ ...grants[0], status: 'pending' }], 'refund-order')).toBe(false);
  });
});
