/**
 * @module lib/supabase/server.ts
 *
 * Supabase Server Client Factory — ELSxGlobal / VaultHost
 * ════════════════════════════════════════════════════════
 *
 * ARCHITECTURE: TWO CLIENTS, TWO PURPOSES
 * ----------------------------------------
 * This module exports TWO distinct client factories. Using the wrong one
 * is a security vulnerability. Read carefully.
 *
 * ┌─────────────────────────────────────────────────────────────────┐
 * │  createUserScopedClient()   ← USE FOR USER DATA                 │
 * │                                                                 │
 * │  - Reads auth session from request cookies                      │
 * │  - Authenticates as the CURRENT USER                            │
 * │  - PostgreSQL role: authenticated (user's row policies apply)   │
 * │  - RLS enforced: user can only see their own rows               │
 * │  - Use in: portal, cloud routes, any user-facing API            │
 * └─────────────────────────────────────────────────────────────────┘
 *
 * ┌─────────────────────────────────────────────────────────────────┐
 * │  createServiceClient()      ← USE FOR ADMIN OPERATIONS ONLY     │
 * │                                                                 │
 * │  - Uses SERVICE_ROLE_KEY (bypasses ALL RLS)                     │
 * │  - Authenticates as service_role (superuser equivalent)         │
 * │  - Can read/write ANY user's data                               │
 * │  - Use in: fulfillment, migrations, admin routes, webhooks      │
 * │  - NEVER use in user-facing routes for user data reads          │
 * └─────────────────────────────────────────────────────────────────┘
 *
 * WRONG PATTERN (IDOR vulnerability — was present in cloud routes):
 *   const supabase = createServerClient()   // was service_role
 *   await supabase.auth.getUser()           // gets user identity
 *   await supabase.from('cloud_tunnels')    // but queries as service_role!
 *   .select()                               // → returns ALL users' tunnels
 *
 * CORRECT PATTERN:
 *   const supabase = createUserScopedClient(request)
 *   const { data: { user } } = await supabase.auth.getUser()
 *   if (!user) return unauthorized()
 *   // Now RLS automatically filters: WHERE user_id = auth.uid()
 *   const { data } = await supabase.from('cloud_tunnels').select()
 *
 * LEGACY EXPORT
 * -------------
 * createServerClient() is kept for backward compat but now returns the
 * USER-SCOPED client (safe default). Code that needs service_role must
 * explicitly call createServiceClient().
 */

import { createServerClient as createSSRClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@/lib/supabase/resilientClient';
import { resilientFetch } from '@/lib/http/resilientFetch';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { getAuthCookieOptions } from '@/lib/supabase/auth-cookie';

const getUrl = () => {
  // Prefer internal gateway; never hairpin through the public site from inside Docker.
  // Coolify sometimes copies NEXT_PUBLIC_SUPABASE_URL into SUPABASE_URL — reject that.
  const raw = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (raw && /elsxglobal\.com/i.test(raw)) {
    return 'http://api-gw:8000';
  }
  if (raw) return raw;
  return 'http://api-gw:8000';
};

const getAnonKey = () =>
  (process.env.ANON_KEY && !process.env.ANON_KEY.includes('placeholder')
    ? process.env.ANON_KEY
    : undefined) ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const getServiceKey = () =>
  (process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('placeholder')
    ? process.env.SUPABASE_SERVICE_ROLE_KEY
    : undefined) ||
  process.env.SERVICE_ROLE_KEY ||
  process.env.SERVICE_KEY ||
  '';

// ─── Cookie helper (legacy cookie name migration) ─────────────────────────────

function buildCookieAdapter() {
  const cookieStore = cookies();
  return {
    getAll() {
      const all = cookieStore.getAll();
      const hasAuth = all.some(c => c.name.startsWith('elsxglobal-auth-token'));
      if (!hasAuth) {
        // Migrate legacy cookie names from previous deployments
        const legacy = all.filter(c =>
          c.name.startsWith('sb-elsxglobal-auth-token') ||
          c.name.startsWith('sb-api-gw-auth-token')
        );
        if (legacy.length > 0) {
          return [
            ...all,
            ...legacy.map(c => ({
              name: c.name.replace(/^sb-(elsxglobal|api-gw)-auth-token/, 'elsxglobal-auth-token'),
              value: c.value,
            })),
          ];
        }
      }
      return all;
    },
    setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
      try {
        cookiesToSet.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        );
      } catch {
        // Silently ignore in Server Components (read-only context)
      }
    },
  };
}

// ─── PUBLIC API ───────────────────────────────────────────────────────────────

/**
 * User-scoped Supabase client.
 *
 * Uses the ANON key + reads auth session from request cookies.
 * RLS is enforced: user sees only their own data.
 *
 * Use this in ALL user-facing route handlers and server components.
 *
 * @example
 * const supabase = createUserScopedClient()
 * const { data: { user } } = await supabase.auth.getUser()
 * if (!user) return unauthorized()
 * const { data } = await supabase.from('cloud_tunnels').select()
 * // Returns only THIS user's tunnels (RLS: WHERE user_id = auth.uid())
 */
export function createUserScopedClient() {
  const url = getUrl();
  const key = getAnonKey();

  if (!key || key.includes('placeholder')) {
    console.error('[supabase/server] CRITICAL: NEXT_PUBLIC_SUPABASE_ANON_KEY not set');
  }

  return createSSRClient(url, key, {
    cookieOptions: getAuthCookieOptions(process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname : undefined),
    cookies: buildCookieAdapter(),
    global: { fetch: resilientFetch },
  });
}

/**
 * Service-role Supabase client.
 *
 * Uses the SERVICE_ROLE_KEY — bypasses ALL Row Level Security.
 * Can read and write any user's data.
 *
 * Use ONLY for:
 *   - Order fulfillment (must access any order atomically)
 *   - Admin API routes (after verifying isMasterAdmin)
 *   - Webhook handlers (no user session available)
 *   - Database migrations
 *
 * NEVER use this to fetch user-facing data in cloud/portal routes.
 *
 * @example
 * // In fulfillment webhook (no user session, needs cross-user access):
 * const supabase = createServiceClient()
 * const { data } = await supabase.rpc('claim_order_for_fulfillment', { p_order_id })
 */
export function createServiceClient() {
  const url = getUrl();
  const key = getServiceKey();

  if (!key || key.includes('placeholder')) {
    throw new Error(
      '[supabase/server] SUPABASE_SERVICE_ROLE_KEY is not set. ' +
      'This is required for service-role operations. ' +
      'Set it in Coolify env vars.'
    );
  }

  if (serviceClient && serviceClient.url === url && serviceClient.key === key) return serviceClient.client;
  const client = buildServiceClient(url, key);
  serviceClient = { url, key, client };
  return client;
}

function buildServiceClient(url: string, key: string) {
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Stateless service-role client, shared by the process.
let serviceClient: { url: string; key: string; client: ReturnType<typeof buildServiceClient> } | null = null;

/**
 * @deprecated Use createUserScopedClient() for user data, createServiceClient() for admin ops.
 *
 * Legacy compat export — now returns USER-SCOPED client (safe default).
 * Previously returned SERVICE_ROLE client, which was an IDOR vulnerability.
 *
 * Code that genuinely needs service_role must call createServiceClient() explicitly.
 */
export function createServerClient() {
  return createUserScopedClient();
}

/** @deprecated Use createUserScopedClient() */
export function createClient_serviceRole() {
  return createServiceClient();
}

/**
 * Named alias for createUserScopedClient().
 * Required by: auth/callback/route.ts, portal/server-action/route.ts
 * These files use it correctly (user-scoped PKCE flow + cookie session).
 */
export { createUserScopedClient as createClient };
