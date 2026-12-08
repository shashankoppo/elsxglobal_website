import { canOnEntity, type EntityKind, type EntityPermission } from '@/lib/iam/catalog';

export interface IamBinding {
  entityType: EntityKind | string;
  entityId: string;
  role: string;
  expiresAt?: string | null;
}

export interface PamGrant {
  action: string;
  expiresAt: string;
  status: string;
}

export function bindingIsLive(binding: IamBinding, now = Date.now()): boolean {
  if (!binding.expiresAt) return true;
  const t = Date.parse(binding.expiresAt);
  return Number.isFinite(t) && t > now;
}

export function canAccessEntity(
  bindings: IamBinding[],
  entityType: string,
  entityId: string,
  permission: EntityPermission,
  now = Date.now()
): boolean {
  return bindings.some(
    (b) =>
      b.entityType === entityType &&
      b.entityId === entityId &&
      bindingIsLive(b, now) &&
      canOnEntity(b.role, permission)
  );
}

/** Own customer record is always owner-scoped. No staff rights come from this. */
export function customerSelfBinding(userId: string): IamBinding {
  return { entityType: 'customer', entityId: userId, role: 'owner' };
}

export function pamGrantAllows(grants: PamGrant[], action: string, now = Date.now()): boolean {
  return grants.some((g) => {
    if (g.action !== action || g.status !== 'active') return false;
    const t = Date.parse(g.expiresAt);
    return Number.isFinite(t) && t > now;
  });
}
