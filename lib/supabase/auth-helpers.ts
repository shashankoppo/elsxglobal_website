/**
 * @module lib/supabase/auth-helpers.ts
 *
 * Authenticated Request Helpers — ELSxGlobal / VaultHost
 * ════════════════════════════════════════════════════════
 *
 * Provides typed helpers for authenticating API route handlers and extracting
 * user identity from verified session data.
 *
 * TRUST MODEL
 * -----------
 * ✓ user.id              — always safe (set by GoTrue, immutable)
 * ✓ user.email           — set by GoTrue, verified
 * ✓ user.app_metadata.*  — set by GoTrue admin API, USER CANNOT EDIT
 * ✗ user.user_metadata.* — USER EDITABLE via updateUser(). NEVER use for security decisions.
 *
 * TENANT ID
 * ---------
 * tenant_id is stored in app_metadata (server-set), NOT user_metadata.
 * Cloud routes were previously reading it from user_metadata — that's forgeable.
 * This module reads it from app_metadata.tenant_id exclusively.
 * Falls back to user.id as the tenant (single-user tenant model).
 *
 * USAGE
 * -----
 * import { requireAuth, requireAdmin } from '@/lib/supabase/auth-helpers'
 *
 * export async function GET(req: NextRequest) {
 *   const auth = await requireAuth()
 *   if (!auth.ok) return auth.response  // 401
 *
 *   const { user, supabase, userId, tenantId } = auth
 *   // supabase is user-scoped — RLS enforced automatically
 *   const { data } = await supabase.from('cloud_tunnels').select()
 *   // Returns only THIS user's tunnels
 * }
 */

import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createUserScopedClient } from './server';

/** Check timing-safe x-admin-secret header (never falls back to service_role key). */
export function hasValidAdminSecret(req: NextRequest | Request): boolean {
  const configured = process.env.ADMIN_SECRET;
  if (!configured) return false;
  const header = req.headers.get('x-admin-secret');
  if (!header) return false;
  try {
    const bufA = Buffer.from(header, 'utf8');
    const bufB = Buffer.from(configured, 'utf8');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export interface AuthContext {
  ok: true;
  user: {
    id: string;
    email: string | undefined;
    /** From app_metadata — safe for privilege decisions */
    role: string | undefined;
    /** From app_metadata — safe for tenant scoping */
    tenantId: string;
    isAdmin: boolean;
  };
  /** User-scoped Supabase client — RLS enforced, sees only user's data */
  supabase: ReturnType<typeof createUserScopedClient>;
  userId: string;
  tenantId: string;
}

export interface AuthFail {
  ok: false;
  response: NextResponse;
}

/**
 * Require an authenticated session for a route handler.
 * Returns an AuthContext with user identity and RLS-scoped client on success,
 * or a 401 response to return immediately on failure.
 */
export async function requireAuth(): Promise<AuthContext | AuthFail> {
  const supabase = createUserScopedClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized', hint: 'Valid session required' },
        { status: 401 }
      ),
    };
  }

  // Read tenant_id and role exclusively from app_metadata (server-set, immutable by user)
  const tenantId = (user.app_metadata?.tenant_id as string | undefined) ?? user.id;
  const role = user.app_metadata?.role as string | undefined;
  const { isMasterAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
  const isAdmin = isMasterAdminFromAppMetadata(user);

  try {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Multi-factor authentication required', hint: 'Complete the second factor, then retry' },
          { status: 401 }
        ),
      };
    }
  } catch {
    /* AAL probe failure does not invent a session; getUser() remains the gate */
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      role,
      tenantId,
      isAdmin,
    },
    supabase,
    userId: user.id,
    tenantId,
  };
}

/**
 * Require an admin session. Returns 401 if unauthenticated, 403 if not admin.
 *
 * @example
 * const auth = await requireAdmin()
 * if (!auth.ok) return auth.response
 */
export async function requireAdmin(): Promise<AuthContext | AuthFail> {
  const auth = await requireAuth();
  if (!auth.ok) return auth;

  if (!auth.user.isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden', hint: 'Admin role required' },
        { status: 403 }
      ),
    };
  }

  return auth;
}

/**
 * Verify that a resource belongs to the authenticated user.
 * Throws if tenantId doesn't match — used to prevent IDOR in explicit ID lookups.
 *
 * @example
 * const auth = await requireAuth()
 * if (!auth.ok) return auth.response
 *
 * const { data: tunnel } = await auth.supabase
 *   .from('cloud_tunnels')
 *   .select()
 *   .eq('id', tunnelId)
 *   .single()
 *
 * // RLS already protects this, but explicit check for defense-in-depth:
 * assertOwnership(tunnel.user_id, auth.userId)
 */
export function assertOwnership(resourceUserId: string, requestingUserId: string): void {
  if (resourceUserId !== requestingUserId) {
    throw new Error(`IDOR: User ${requestingUserId} attempted to access resource owned by ${resourceUserId}`);
  }
}
