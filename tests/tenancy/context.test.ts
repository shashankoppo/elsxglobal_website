import { afterEach, describe, expect, it } from 'vitest';
import {
  TENANT_CONTEXT_FLAG,
  currentContext,
  detectUserMetadataSpoof,
  isTenantContextEnforcementEnabled,
  runWithTenantContext,
  tenantContextFromAppMetadata,
} from '@/lib/tenancy';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('W1.2 TenantContext flag (default OFF)', () => {
  afterEach(() => {
    delete process.env[TENANT_CONTEXT_FLAG];
  });

  it('flag-off: currentContext returns null when unset (no throw)', () => {
    delete process.env[TENANT_CONTEXT_FLAG];
    expect(isTenantContextEnforcementEnabled()).toBe(false);
    expect(currentContext()).toBeNull();
  });

  it('flag-on: currentContext throws when unset (fail-closed)', () => {
    process.env[TENANT_CONTEXT_FLAG] = 'true';
    expect(() => currentContext()).toThrow(/TenantContext missing/);
  });
});

describe('W1.2 spoof / forgery detection', () => {
  it('detects user_metadata admin role spoof when app_metadata has no admin', () => {
    const r = detectUserMetadataSpoof({
      appMetadata: { role: 'user', tenant_id: USER_A },
      userMetadata: { role: 'admin' },
    });
    expect(r.spoofed).toBe(true);
    expect(r.reasons.join(' ')).toMatch(/user_metadata\.role/);
  });

  it('detects tenant_id forgery across metadata planes', () => {
    const r = detectUserMetadataSpoof({
      appMetadata: { tenant_id: USER_A },
      userMetadata: { tenant_id: USER_B },
    });
    expect(r.spoofed).toBe(true);
    expect(r.reasons.join(' ')).toMatch(/tenant_id/);
  });

  it('tenantContextFromAppMetadata ignores user_metadata entirely', () => {
    const ctx = tenantContextFromAppMetadata({
      userId: USER_A,
      appMetadata: { tenant_id: 'ten_real', role: 'user' },
    });
    expect(ctx.tenantId).toBe('ten_real');
    expect(ctx.tenantSource).toBe('app_metadata');
    expect(ctx.userId).toBe(USER_A);
  });
});

describe('W1.2 rotation / isolation of ALS context', () => {
  it('nested runWithTenantContext does not leak outer tenant after exit', () => {
    delete process.env[TENANT_CONTEXT_FLAG];
    const outer = tenantContextFromAppMetadata({
      userId: USER_A,
      appMetadata: { tenant_id: 'ten_a' },
    });
    const inner = tenantContextFromAppMetadata({
      userId: USER_B,
      appMetadata: { tenant_id: 'ten_b' },
    });

    runWithTenantContext(outer, () => {
      expect(currentContext()?.tenantId).toBe('ten_a');
      runWithTenantContext(inner, () => {
        expect(currentContext()?.tenantId).toBe('ten_b');
      });
      expect(currentContext()?.tenantId).toBe('ten_a');
    });
    expect(currentContext()).toBeNull();
  });

  it('rejects non-app_metadata tenantSource at assert boundary', () => {
    expect(() =>
      runWithTenantContext(
        {
          userId: USER_A,
          tenantId: USER_A,
          role: null,
          establishedAt: new Date().toISOString(),
          // @ts-expect-error intentional forgery
          tenantSource: 'user_metadata',
        },
        () => null
      )
    ).toThrow();
  });
});
