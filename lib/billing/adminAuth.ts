import { createClient } from '@/lib/supabase/resilientClient';
import { type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  isMasterAdminFromAppMetadata,
  normalizeAdminUsersRole,
  resolveAdminRoleFromAppMetadata,
  type AdminRole,
} from '@/lib/billing/adminPrivilege';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';

export interface AdminAuthResult {
  authorized: boolean;
  error?: string;
  status: number;
  supabaseAdmin: SupabaseClient | null;
  userId?: string | null;
  /** Canonical staff role after app_metadata (+ optional admin_users) resolution. */
  role?: AdminRole;
}

function safeCompare(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Validates admin request via x-admin-secret header OR verified admin session.
 * Auth uses supabase.auth.getUser() ONLY — no unsigned JWT decode fallback.
 * Service client uses internal SUPABASE_URL (api-gw), never public hairpin.
 */
export async function verifyAdminRequest(request: Request): Promise<AdminAuthResult> {
  const adminSecretHeader = request.headers.get('x-admin-secret');
  // ADMIN_SECRET only — never fall back to service role key (AGENTS / SECURITY.md).
  const configuredSecret = process.env.ADMIN_SECRET;

  let supabaseAdmin: SupabaseClient;
  try {
    supabaseAdmin = createServiceClient();
  } catch {
    // Fallback for tests / partial env: still prefer internal gateway URL.
    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseServiceKey) {
      return {
        authorized: false,
        error: 'Server configuration error: missing Supabase credentials',
        status: 500,
        supabaseAdmin: null,
      };
    }
    supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
  }

  // 1. Direct Secret Header Match (Timing-Safe) — treated as master for automation
  if (adminSecretHeader && configuredSecret && safeCompare(adminSecretHeader, configuredSecret)) {
    return {
      authorized: true,
      status: 200,
      supabaseAdmin,
      userId: 'admin-service-account',
      role: 'master',
    };
  }

  // 2. Cookie session — getUser() verifies HMAC with GoTrue via internal gateway
  try {
    const supabase = createUserScopedClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = !authError && authData?.user ? authData.user : null;

    if (!user) {
      return {
        authorized: false,
        error: 'Unauthorized: Admin authentication required',
        status: 401,
        supabaseAdmin: null,
      };
    }

    if (isMasterAdminFromAppMetadata(user)) {
      return {
        authorized: true,
        status: 200,
        supabaseAdmin,
        userId: user.id,
        role: 'master',
      };
    }

    const metadataRole = resolveAdminRoleFromAppMetadata(user);
    if (metadataRole !== 'none') {
      return {
        authorized: true,
        status: 200,
        supabaseAdmin,
        userId: user.id,
        role: metadataRole,
      };
    }

    const { data: adminRecord } = await supabaseAdmin
      .from('admin_users')
      .select('id, role, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (adminRecord && adminRecord.is_active) {
      const dbRole = normalizeAdminUsersRole(adminRecord.role);
      if (dbRole !== 'none') {
        return {
          authorized: true,
          status: 200,
          supabaseAdmin,
          userId: user.id,
          role: dbRole,
        };
      }
    }
  } catch (err) {
    console.warn('Session admin check warning:', err);
  }

  return {
    authorized: false,
    error: 'Unauthorized: Admin authentication required',
    status: 401,
    supabaseAdmin: null,
  };
}
