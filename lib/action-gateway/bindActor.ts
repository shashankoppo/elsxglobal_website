/**
 * Bind Action Gateway actor to a verified server identity.
 * Client-supplied roles, tenant, and actor id are discarded.
 */

import type { ActionActor, ActionIntent } from '@/lib/action-gateway/types';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';

export type VerifiedActorUser = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
};

export function rolesFromVerifiedUser(user: VerifiedActorUser): string[] {
  const meta = user.app_metadata || {};
  const role = String(meta.role || '').toLowerCase();
  const adminRole = String(meta.admin_role || '').toLowerCase();
  const roles = new Set<string>(['developer']);
  if (isStaffAdminFromAppMetadata(user)) {
    roles.add('admin');
    if (role === 'admin' || adminRole === 'master' || adminRole === 'superadmin') {
      roles.add('super_admin');
    }
  }
  return Array.from(roles);
}

export function bindIntentToVerifiedUser(intent: ActionIntent, user: VerifiedActorUser): ActionIntent {
  const tenantId = String(user.app_metadata?.tenant_id || user.id);
  const actor: ActionActor = {
    id: user.id,
    type: 'user',
    tenantId,
    email: user.email || undefined,
    roles: rolesFromVerifiedUser(user),
    clientIp: intent.actor?.clientIp,
  };
  return { ...intent, actor };
}
