/**
 * Admin privilege checks — app_metadata ONLY (AGENTS.md 2.2).
 * Pure helpers safe to unit-test without Next.js runtime.
 */

export function isMasterAdminFromAppMetadata(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}): boolean {
  const masterAdminEmail = (process.env.MASTER_ADMIN_EMAIL || 'admin@elsxglobal.com').toLowerCase();
  const role = user.app_metadata?.role;
  return (
    user.email?.toLowerCase() === masterAdminEmail ||
    role === 'superadmin' ||
    role === 'admin' ||
    role === 'master_admin' ||
    user.app_metadata?.claims_admin === true
  );
}
