import { describe, expect, it, vi } from 'vitest';
import { canOperateListedDomain, resolveCustomerServiceAccess } from '@/lib/portal/serviceAccess';
import { customerMayReceiveCredentials } from '@/lib/portal/customerServices';

const OWNER = '22222222-2222-4222-8222-222222222222';
const OPERATOR = '33333333-3333-4333-8333-333333333333';
const VIEWER = '44444444-4444-4444-8444-444444444444';
const STRANGER = '99999999-9999-4999-8999-999999999999';

function client(bindings: Array<Record<string, unknown>>, membership?: Record<string, unknown> | null) {
  return {
    from: vi.fn((table: string) => {
      const q: Record<string, unknown> = {};
      const self = () => q;
      q.select = vi.fn(self);
      q.eq = vi.fn(self);
      q.maybeSingle = vi.fn(async () => ({ data: table === 'organization_members' ? membership || null : null, error: null }));
      q.then = (resolve: (value: { data: unknown; error: null }) => unknown) =>
        resolve({ data: table === 'iam_bindings' ? bindings : [], error: null });
      return q;
    }),
  };
}

const delivered = {
  id: 'svc',
  user_id: OWNER,
  status: 'active',
  setup_status: 'ready',
  password: 'secret',
};

describe('company seat service access', () => {
  it('lets the owner operate and receive delivered credentials', async () => {
    const access = await resolveCustomerServiceAccess(client([]) as never, delivered, OWNER);
    expect(access.role).toBe('owner');
    expect(access.mayOperate).toBe(true);
    expect(customerMayReceiveCredentials(delivered, OWNER, access)).toBe(true);
  });

  it('lets an operator seat run the server and read delivered credentials', async () => {
    const access = await resolveCustomerServiceAccess(
      client([{ entity_id: OWNER, role: 'operator' }]) as never,
      delivered,
      OPERATOR,
    );
    expect(access.role).toBe('operator');
    expect(access.mayOperate).toBe(true);
    expect(access.mayCredentials).toBe(true);
  });

  it('lets a viewer read the service without credentials or operate rights', async () => {
    const access = await resolveCustomerServiceAccess(
      client([{ entity_id: OWNER, role: 'viewer' }]) as never,
      delivered,
      VIEWER,
    );
    expect(access.mayRead).toBe(true);
    expect(access.mayOperate).toBe(false);
    expect(customerMayReceiveCredentials(delivered, VIEWER, access)).toBe(false);
  });

  it('denies a stranger', async () => {
    const access = await resolveCustomerServiceAccess(client([]) as never, delivered, STRANGER);
    expect(access.allowed).toBe(false);
  });

  it('lets an operator seat or org operator manage a listed domain', () => {
    expect(canOperateListedDomain({ user_id: OWNER }, [OWNER], [])).toBe(true);
    expect(canOperateListedDomain({ user_id: OWNER, org_id: 'org-1' }, [STRANGER], ['org-1'])).toBe(true);
    expect(canOperateListedDomain({ user_id: OWNER, org_id: 'org-1' }, [STRANGER], [])).toBe(false);
  });
});
