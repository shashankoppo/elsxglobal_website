/**
 * W1.2 — request-scoped TenantContext (AsyncLocalStorage).
 * Flag ENABLE_TENANT_CONTEXT_ENFORCEMENT default OFF — no behavior change until enabled.
 */
import { AsyncLocalStorage } from 'async_hooks';
import {
  assertTenantContext,
  type TenantContext,
} from '@vaulthost/contracts';

export const TENANT_CONTEXT_FLAG = 'ENABLE_TENANT_CONTEXT_ENFORCEMENT';

export function isTenantContextEnforcementEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[TENANT_CONTEXT_FLAG] === 'true';
}

const store = new AsyncLocalStorage<TenantContext>();

/** Establish context for the duration of `fn`. Spoofed user_metadata must not be used. */
export function runWithTenantContext<T>(
  ctx: TenantContext,
  fn: () => T
): T {
  const verified = assertTenantContext(ctx);
  if (verified.tenantSource !== 'app_metadata') {
    throw new Error('TenantContext.tenantSource must be app_metadata');
  }
  return store.run(verified, fn);
}

/**
 * Current request tenant context.
 * When enforcement is OFF: returns null if unset (legacy callers continue).
 * When enforcement is ON: throws if unset (fail-closed).
 */
export function currentContext(
  env: NodeJS.ProcessEnv = process.env
): TenantContext | null {
  const ctx = store.getStore() ?? null;
  if (!ctx && isTenantContextEnforcementEnabled(env)) {
    throw new Error('TenantContext missing under ENABLE_TENANT_CONTEXT_ENFORCEMENT=true');
  }
  return ctx;
}

/** Build TenantContext exclusively from verified app_metadata fields. */
export function tenantContextFromAppMetadata(input: {
  userId: string;
  appMetadata: Record<string, unknown> | null | undefined;
}): TenantContext {
  const tenantId =
    (typeof input.appMetadata?.tenant_id === 'string' &&
      input.appMetadata.tenant_id.trim()) ||
    input.userId;
  const role =
    typeof input.appMetadata?.role === 'string' ? input.appMetadata.role : null;
  return assertTenantContext({
    userId: input.userId,
    tenantId,
    role,
    establishedAt: new Date().toISOString(),
    tenantSource: 'app_metadata',
  });
}

/**
 * Reject forged claims that try to elevate via user_metadata.
 * Returns true when user_metadata.role/tenant_id disagree with app_metadata (spoof attempt).
 */
export function detectUserMetadataSpoof(input: {
  appMetadata: Record<string, unknown> | null | undefined;
  userMetadata: Record<string, unknown> | null | undefined;
}): { spoofed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const appRole = input.appMetadata?.role;
  const userRole = input.userMetadata?.role;
  if (
    typeof userRole === 'string' &&
    userRole.length > 0 &&
    userRole !== appRole &&
    (userRole === 'admin' || userRole === 'superadmin')
  ) {
    reasons.push('user_metadata.role claims admin/superadmin without app_metadata');
  }
  const appTenant = input.appMetadata?.tenant_id;
  const userTenant = input.userMetadata?.tenant_id;
  if (
    typeof userTenant === 'string' &&
    userTenant.length > 0 &&
    typeof appTenant === 'string' &&
    appTenant.length > 0 &&
    userTenant !== appTenant
  ) {
    reasons.push('user_metadata.tenant_id disagrees with app_metadata.tenant_id');
  }
  return { spoofed: reasons.length > 0, reasons };
}
