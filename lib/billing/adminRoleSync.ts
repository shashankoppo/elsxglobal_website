/**
 * D-05 — Mirror staff roles into GoTrue app_metadata (AGENTS.md 2.2).
 *
 * Privilege is ONLY trusted from app_metadata. admin_users is the operator
 * registry; promote/demote MUST update both the registry and GoTrue.
 * user_metadata is NEVER written for privilege.
 */

import type { AdminRole } from '@/lib/billing/adminPrivilege';
import { normalizeAdminUsersRole } from '@/lib/billing/adminPrivilege';

export type AssignableStaffRole =
  | 'admin'
  | 'billing_admin'
  | 'support_admin'
  | 'ops_admin'
  | 'readonly_admin';

const ASSIGNABLE = new Set<string>([
  'admin',
  'superadmin',
  'master_admin',
  'billing_admin',
  'support_admin',
  'ops_admin',
  'readonly_admin',
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_RE.test(value.trim()));
}

export function parseAssignableStaffRole(raw: string | null | undefined): AssignableStaffRole | null {
  if (!raw) return null;
  const n = normalizeAdminUsersRole(raw);
  if (n === 'master') return 'admin';
  if (n === 'none') return null;
  return n as AssignableStaffRole;
}

export function isAssignableStaffRole(raw: string): boolean {
  return ASSIGNABLE.has(raw.toLowerCase().trim()) || parseAssignableStaffRole(raw) !== null;
}

/** Build the app_metadata patch that middleware / RBAC will trust. */
export function buildStaffAppMetadataPatch(
  existing: Record<string, unknown> | null | undefined,
  role: AssignableStaffRole | 'none'
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(existing || {}) };

  if (role === 'none') {
    delete next.role;
    delete next.admin_role;
    delete next.claims_admin;
    return next;
  }

  if (role === 'admin') {
    next.role = 'admin';
    delete next.admin_role;
    return next;
  }

  // Scoped staff: keep role out of MASTER_ROLES; use admin_role for matrix.
  next.admin_role = role;
  if (typeof next.role === 'string' && ['admin', 'superadmin', 'master_admin', 'master'].includes(next.role)) {
    delete next.role;
  } else if (typeof next.role === 'string' && next.role === role) {
    // Already mirrored as role=ops_admin etc. — keep both for resolveAdminRoleFromAppMetadata
  } else {
    next.role = role;
  }
  return next;
}

export function staffRoleToAdminUsersDbRole(role: AssignableStaffRole): string {
  return role === 'admin' ? 'admin' : role;
}

export function adminUsersDbRoleToCanonical(dbRole: string | null | undefined): AdminRole {
  return normalizeAdminUsersRole(dbRole);
}

export type GoTrueAdminClient = {
  auth: {
    admin: {
      getUserById: (id: string) => Promise<{
        data: { user: { id: string; email?: string | null; app_metadata?: Record<string, unknown> | null } | null };
        error: { message: string } | null;
      }>;
      listUsers: (params?: { page?: number; perPage?: number }) => Promise<{
        data: { users: Array<{ id: string; email?: string | null; app_metadata?: Record<string, unknown> | null }> };
        error: { message: string } | null;
      }>;
      updateUserById: (
        id: string,
        attributes: { app_metadata?: Record<string, unknown> }
      ) => Promise<{ data: { user: unknown }; error: { message: string } | null }>;
    };
  };
  from: (table: string) => {
    upsert: (
      row: Record<string, unknown>,
      opts?: { onConflict?: string }
    ) => Promise<{ error: { message: string } | null }>;
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
    };
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{
          data: Record<string, unknown> | null;
          error: { message: string } | null;
        }>;
      };
      order: (col: string, opts?: { ascending?: boolean }) => Promise<{
        data: Record<string, unknown>[] | null;
        error: { message: string } | null;
      }>;
    };
  };
};

async function findUserIdByEmail(
  supabaseAdmin: GoTrueAdminClient,
  email: string
): Promise<{ userId: string } | { error: string }> {
  const needle = email.toLowerCase().trim();
  for (let page = 1; page <= 25; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return { error: 'Failed to look up user' };
    const users = data?.users || [];
    const found = users.find((u) => u.email?.toLowerCase() === needle);
    if (found) return { userId: found.id };
    if (users.length < 200) break;
  }
  return { error: 'User not found for email' };
}

/**
 * Promote / assign / demote a staff admin.
 * Always mirrors into app_metadata via GoTrue admin API.
 */
export async function syncStaffAdminRole(
  supabaseAdmin: GoTrueAdminClient,
  opts: {
    userId?: string;
    email?: string;
    role: AssignableStaffRole | 'none';
    actorEmail?: string | null;
  }
): Promise<{ ok: true; userId: string; role: AssignableStaffRole | 'none' } | { ok: false; error: string }> {
  try {
    const rawUserId = String(opts.userId || '').trim();
    let userId = isUuid(rawUserId) ? rawUserId : '';
    let email = (opts.email || '').toLowerCase().trim();

    if (!userId && rawUserId && !email) {
      return { ok: false, error: 'User UUID must be a full UUID. Paste the email instead, or copy the full id from Users.' };
    }

    if (!userId && email) {
      const found = await findUserIdByEmail(supabaseAdmin, email);
      if ('error' in found) return { ok: false, error: found.error };
      userId = found.userId;
    }

    if (!userId) return { ok: false, error: 'Enter the account email, or a full user UUID' };

    const { data: existingRes, error: getErr } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (getErr || !existingRes.user) {
      if (email) {
        const found = await findUserIdByEmail(supabaseAdmin, email);
        if ('error' in found) return { ok: false, error: 'User not found' };
        userId = found.userId;
        const retry = await supabaseAdmin.auth.admin.getUserById(userId);
        if (retry.error || !retry.data.user) return { ok: false, error: 'User not found' };
        existingRes.user = retry.data.user;
      } else {
        return { ok: false, error: 'User not found' };
      }
    }

    email = (existingRes.user.email || email || '').toLowerCase();
    const nextMeta = buildStaffAppMetadataPatch(existingRes.user.app_metadata, opts.role);

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: nextMeta,
    });
    if (updErr) {
      console.warn('[adminRoleSync] GoTrue update failed:', updErr.message);
      return { ok: false, error: 'Failed to update staff privileges' };
    }

    const verified = await supabaseAdmin.auth.admin.getUserById(userId);
    const liveMeta = (verified.data.user?.app_metadata || {}) as Record<string, unknown>;
    const { resolveAdminRoleFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
    const liveRole = resolveAdminRoleFromAppMetadata({
      email: verified.data.user?.email,
      app_metadata: liveMeta,
    });
    const expected = opts.role === 'none' ? 'none' : opts.role === 'admin' ? 'master' : opts.role;
    if (liveRole !== expected) {
      return {
        ok: false,
        error: 'Auth accepted the write, but the live privilege did not match. Retry assign.',
      };
    }

    if (opts.role === 'none') {
      const { error: deactErr } = await supabaseAdmin
        .from('admin_users')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (deactErr && email) {
        await supabaseAdmin
          .from('admin_users')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('email', email);
      }
    } else if (email) {
      const dbRole = staffRoleToAdminUsersDbRole(opts.role);
      const existing = await supabaseAdmin
        .from('admin_users')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle?.();
      const existingId = existing && typeof existing === 'object' && 'data' in existing
        ? (existing as { data?: { id?: string } | null }).data?.id
        : undefined;
      if (existingId) {
        const { error: updReg } = await supabaseAdmin
          .from('admin_users')
          .update({
            email,
            role: dbRole,
            is_active: true,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId);
        if (updReg) {
          return {
            ok: false,
            error: 'Privileges were updated in auth, but the staff registry write failed. Retry assign.',
          };
        }
      } else {
        const { error: upsertErr } = await supabaseAdmin.from('admin_users').upsert(
          {
            user_id: userId,
            email,
            role: dbRole,
            is_active: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'email' }
        );
        if (upsertErr) {
          console.warn('[adminRoleSync] admin_users upsert warn:', upsertErr.message);
          return {
            ok: false,
            error: 'Privileges were updated in auth, but the staff registry write failed. Retry assign.',
          };
        }
      }
    }

    return { ok: true, userId, role: opts.role };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Staff role update failed';
    console.warn('[adminRoleSync]', message);
    return { ok: false, error: 'Staff role update failed. Check the email and retry.' };
  }
}
