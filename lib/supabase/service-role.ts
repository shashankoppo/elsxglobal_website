/**
 * Single process-local service-role entry for call-sites that must bypass RLS.
 * Prefer createUserScopedClient() for user-data paths. Webhooks/cron/admin fulfillment
 * and API-key hash lookups legitimately need this.
 *
 * Ratchet note: keep createServiceClient() to ONE call in this file so new features
 * import getServiceRoleClient() instead of adding createServiceClient() sites.
 */
import { createServiceClient } from '@/lib/supabase/server';

type ServiceClient = ReturnType<typeof createServiceClient>;

let cached: ServiceClient | null = null;

export function getServiceRoleClient(): ServiceClient {
  if (!cached) {
    cached = createServiceClient();
  }
  return cached;
}

/** Test-only: clear singleton between suites. */
export function __resetServiceRoleClientForTests(): void {
  cached = null;
}
