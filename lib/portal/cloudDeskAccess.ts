/**
 * Cloud desk access for company seats.
 * Viewers and billing seats read inventory. Operators may mutate.
 * Credentials stay with owner and operator seats.
 */

import {
  listAccessibleOwnerIds,
  listCompanySeatGrants,
  type CustomerAccessRole,
} from '@/lib/portal/serviceAccess';

type AccessClient = {
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function safeOwnerIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter((id) => UUID_RE.test(id))));
}

export async function listCloudDeskOwnerIds(
  supabase: AccessClient,
  callerId: string
): Promise<string[]> {
  return safeOwnerIds(await listAccessibleOwnerIds(supabase, callerId));
}

export async function callerCloudDeskRole(
  supabase: AccessClient,
  callerId: string,
  ownerId: string
): Promise<CustomerAccessRole | null> {
  if (!callerId || !ownerId) return null;
  if (callerId === ownerId) return 'owner';
  const grants = await listCompanySeatGrants(supabase, callerId);
  const seat = grants.find((row) => row.ownerId === ownerId);
  return seat?.role || null;
}

export async function callerMayOperateCloudOwner(
  supabase: AccessClient,
  callerId: string,
  ownerId: string
): Promise<boolean> {
  const role = await callerCloudDeskRole(supabase, callerId, ownerId);
  return role === 'owner' || role === 'operator';
}

export async function resolveCloudCreateOwnerId(
  supabase: AccessClient,
  callerId: string,
  requestedOwnerId?: string | null
): Promise<{ ownerId: string; error?: string }> {
  const requested = String(requestedOwnerId || '').trim();
  if (!requested) {
    const grants = await listCompanySeatGrants(supabase, callerId);
    const operatorOwners = grants.filter((row) => row.role === 'operator').map((row) => row.ownerId);
    if (operatorOwners.length === 1) return { ownerId: operatorOwners[0] };
    return { ownerId: callerId };
  }
  if (requested === callerId) {
    return { ownerId: callerId };
  }
  if (!UUID_RE.test(requested)) {
    return { ownerId: callerId, error: 'owner_id must be a UUID' };
  }
  const mayOperate = await callerMayOperateCloudOwner(supabase, callerId, requested);
  if (!mayOperate) {
    return { ownerId: callerId, error: 'Operator seat required to create on this account' };
  }
  return { ownerId: requested };
}

export async function refuseUnlessCloudOperator(
  supabase: AccessClient,
  callerId: string,
  ownerId: string
): Promise<string | null> {
  const mayOperate = await callerMayOperateCloudOwner(supabase, callerId, ownerId);
  return mayOperate ? null : 'Operator seat required to change this inventory';
}
