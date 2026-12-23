import crypto from 'crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TENANT_CONTEXT_HEADER,
  assertSignedTenantHeaderBound,
  verifyTenantContextHeader,
} from '@/lib/tenancy/signedContext';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function signHeader(userId: string, privateKey: crypto.KeyObject): string {
  const ctx = {
    userId,
    tenantId: userId,
    role: null,
    establishedAt: new Date().toISOString(),
    tenantSource: 'app_metadata' as const,
  };
  const payload = Buffer.from(JSON.stringify(ctx));
  const sig = crypto.sign(null, payload, privateKey).toString('base64url');
  return Buffer.from(JSON.stringify({ ctx, sig }), 'utf8').toString('base64url');
}

describe('signed x-vh-tenant-context', () => {
  afterEach(() => {
    delete process.env.TENANT_CONTEXT_PUBLIC_KEY;
  });

  it('verifies Ed25519 payload and binds to the session user', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    process.env.TENANT_CONTEXT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const raw = signHeader(USER_A, privateKey);
    expect(verifyTenantContextHeader(raw)?.userId).toBe(USER_A);

    const headers = new Headers({ [TENANT_CONTEXT_HEADER]: raw });
    expect(assertSignedTenantHeaderBound(headers, USER_A)).toEqual({ ok: true });
    expect(assertSignedTenantHeaderBound(headers, USER_B).ok).toBe(false);
  });

  it('rejects unsigned or tampered headers', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    process.env.TENANT_CONTEXT_PUBLIC_KEY = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const raw = signHeader(USER_A, privateKey);
    const tampered = raw.slice(0, -2) + 'aa';
    expect(verifyTenantContextHeader(tampered)).toBeNull();
    const headers = new Headers({ [TENANT_CONTEXT_HEADER]: 'not-a-signed-blob' });
    expect(assertSignedTenantHeaderBound(headers, USER_A).ok).toBe(false);
  });
});
