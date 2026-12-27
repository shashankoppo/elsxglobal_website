import { NextResponse } from 'next/server';
import { hasAdminPermission, type AdminPermission, type AdminRole } from '@/lib/billing/adminPrivilege';
import type { AdminAuthResult } from '@/lib/billing/adminAuth';

export function denyUnlessAdminPermission(
  auth: AdminAuthResult,
  permission: AdminPermission
): NextResponse | null {
  const role = (auth.role || 'none') as AdminRole;
  if (role === 'master') return null;
  if (!hasAdminPermission(role, permission)) {
    return NextResponse.json({ error: 'Forbidden: insufficient admin role for this action' }, { status: 403 });
  }
  return null;
}
