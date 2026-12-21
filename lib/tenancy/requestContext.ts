/**
 * Wire TenantContext from a verified GoTrue user (app_metadata only).
 */
import type { User } from '@supabase/supabase-js';
import {
  detectUserMetadataSpoof,
  runWithTenantContext,
  tenantContextFromAppMetadata,
  isTenantContextEnforcementEnabled,
} from '@/lib/tenancy/context';
import type { TenantContext } from '@vaulthost/contracts';

export function tenantContextFromUser(user: User): TenantContext {
  const spoof = detectUserMetadataSpoof({
    appMetadata: (user.app_metadata || {}) as Record<string, unknown>,
    userMetadata: (user.user_metadata || {}) as Record<string, unknown>,
  });
  if (spoof.spoofed && isTenantContextEnforcementEnabled()) {
    throw new Error(`Tenant spoof blocked: ${spoof.reasons.join('; ')}`);
  }
  return tenantContextFromAppMetadata({
    userId: user.id,
    appMetadata: (user.app_metadata || {}) as Record<string, unknown>,
  });
}

/** Run async work under ALS tenant context derived from getUser(). */
export async function withUserTenantContext<T>(
  user: User,
  fn: () => Promise<T>
): Promise<T> {
  const ctx = tenantContextFromUser(user);
  return runWithTenantContext(ctx, fn);
}

/** Header used for signed tenant context (verify+strip at edge). */
export const TENANT_CONTEXT_HEADER = 'x-vh-tenant-context';
