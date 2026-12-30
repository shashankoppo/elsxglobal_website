/**
 * IAM + PAM catalog.
 * Staff privilege still comes only from app_metadata (AGENTS.md 2.2).
 * Bindings scope customers, partners, and resellers. They never grant staff.
 */

export type EntityKind = 'customer' | 'partner' | 'reseller' | 'service' | 'organization'

export type EntityRole = 'owner' | 'operator' | 'billing' | 'viewer';

export type EntityPermission =
  | 'entity.read'
  | 'entity.write'
  | 'entity.billing'
  | 'entity.operate';

export const ENTITY_ROLE_PERMISSIONS: Record<EntityRole, ReadonlySet<EntityPermission>> = {
  owner: new Set(['entity.read', 'entity.write', 'entity.billing', 'entity.operate']),
  operator: new Set(['entity.read', 'entity.operate']),
  billing: new Set(['entity.read', 'entity.billing']),
  viewer: new Set(['entity.read']),
};

/** Destructive staff actions that require a live PAM grant for non-master roles. */
export const PAM_REQUIRED_ACTIONS = new Set([
  'refund-order',
  'revoke-admin',
  'set-admin-role',
  'save-payment-settings',
  'delete-node',
  'set-node-api-key',
  'save-provisioning-settings',
  'reveal-service-credentials',
  'deliver-credentials',
  'wallet-credit',
  'bulk-delete-orders',
  'delete-customer-user',
  'correct-customer-identity',
]);

/** PAM actions a scoped staff role can actually perform after a grant. */
export const PAM_SCOPED_ACTIONS = [
  'refund-order',
  'save-payment-settings',
  'delete-node',
  'set-node-api-key',
  'save-provisioning-settings',
  'reveal-service-credentials',
  'deliver-credentials',
  'wallet-credit',
] as const;

export const PAM_GRANT_MINUTES = 60;

export function entityPermissions(role: string): ReadonlySet<EntityPermission> {
  if (role in ENTITY_ROLE_PERMISSIONS) {
    return ENTITY_ROLE_PERMISSIONS[role as EntityRole];
  }
  return new Set();
}

export function canOnEntity(role: string, permission: EntityPermission): boolean {
  return entityPermissions(role).has(permission);
}
