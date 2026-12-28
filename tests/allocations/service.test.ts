import { describe, expect, it } from 'vitest';
import { allocationStatus, scopedAllocationKinds } from '@/lib/allocations/service';
import { getModel } from '@/lib/models/registry';

describe('resource allocations', () => {
  it('computes remaining lifecycle from schedule and revoke', () => {
    expect(allocationStatus({ status: 'revoked', remaining: 5 })).toBe('revoked');
    expect(allocationStatus({ status: 'active', remaining: 0 })).toBe('exhausted');
    expect(
      allocationStatus({
        status: 'active',
        remaining: 4,
        expires_at: new Date(Date.now() - 1000).toISOString(),
      })
    ).toBe('expired');
  });

  it('scopes staff views and registers the IR model', () => {
    expect(scopedAllocationKinds('master')).toBeNull();
    expect(scopedAllocationKinds('billing_admin')).toEqual(['credits', 'wallet']);
    expect(scopedAllocationKinds('readonly_admin')).toEqual([]);
    expect(getModel('resource.allocation')?.table).toBe('resource_allocations');
  });
});
