/**
 * PR-C — Ed25519-signed x-vh-tenant-context verify + strip helper.
 * When TENANT_CONTEXT_PUBLIC_KEY is unset, inbound header is treated as untrusted and stripped.
 */
import crypto from 'crypto';
import { TENANT_CONTEXT_HEADER } from '@/lib/tenancy/headers';
import type { TenantContext } from '@vaulthost/contracts';
import { assertTenantContext } from '@vaulthost/contracts';

export { TENANT_CONTEXT_HEADER };

type SignedBlob = {
  ctx: TenantContext;
  sig: string;
  kid?: string;
};

function getVerifyKey(): crypto.KeyObject | null {
  const pem = process.env.TENANT_CONTEXT_PUBLIC_KEY?.trim();
  if (!pem) return null;
  try {
    return crypto.createPublicKey(pem);
  } catch {
    return null;
  }
}

/** Verify signed header payload; returns null if missing/invalid. */
export function verifyTenantContextHeader(raw: string | null): TenantContext | null {
  if (!raw) return null;
  const key = getVerifyKey();
  if (!key) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as SignedBlob;
    const payload = Buffer.from(JSON.stringify(parsed.ctx));
    const sig = Buffer.from(parsed.sig, 'base64url');
    const ok = crypto.verify(null, payload, key, sig);
    if (!ok) return null;
    return assertTenantContext(parsed.ctx);
  } catch {
    return null;
  }
}

/** Strip untrusted tenant context header from a Headers clone. */
export function stripUntrustedTenantContextHeader(headers: Headers): void {
  const raw = headers.get(TENANT_CONTEXT_HEADER);
  if (!raw) return;
  const verified = verifyTenantContextHeader(raw);
  if (!verified) {
    headers.delete(TENANT_CONTEXT_HEADER);
  }
}

/**
 * If a signed tenant header is present, it must verify and match the session user.
 * Privilege still comes from getUser()/app_metadata — the header is a binding check only.
 */
export function assertSignedTenantHeaderBound(
  headers: Headers,
  expectedUserId: string
): { ok: true } | { ok: false; reason: string } {
  const raw = headers.get(TENANT_CONTEXT_HEADER);
  if (!raw) return { ok: true };
  const verified = verifyTenantContextHeader(raw);
  if (!verified) return { ok: false, reason: 'Untrusted tenant context header' };
  if (verified.userId !== expectedUserId) {
    return { ok: false, reason: 'Tenant context user mismatch' };
  }
  return { ok: true };
}
