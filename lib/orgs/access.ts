import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrgMemberRole } from '@/lib/orgs/types'

const MANAGE_ROLES: OrgMemberRole[] = ['owner', 'operator', 'billing']

export async function getOrgMembership(
  admin: SupabaseClient,
  orgId: string,
  userId: string
) {
  const { data } = await admin
    .from('organization_members')
    .select('id, role, status')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle()
  return data
}

export async function canManageOrg(
  admin: SupabaseClient,
  orgId: string,
  userId: string
): Promise<boolean> {
  const m = await getOrgMembership(admin, orgId, userId)
  if (!m) return false
  return MANAGE_ROLES.includes(m.role as OrgMemberRole) || m.role === 'owner'
}

export async function canInviteToOrg(
  admin: SupabaseClient,
  orgId: string,
  userId: string
): Promise<boolean> {
  const m = await getOrgMembership(admin, orgId, userId)
  return Boolean(m && (m.role === 'owner' || m.role === 'billing' || m.role === 'operator'))
}

/** Resolve org ids the user may bill under (owner/billing/operator). */
export async function listBillableOrgIds(
  admin: SupabaseClient,
  userId: string
): Promise<string[]> {
  const { data } = await admin
    .from('organization_members')
    .select('org_id, role')
    .eq('user_id', userId)
    .eq('status', 'active')
    .in('role', ['owner', 'billing', 'operator'])
  return (data || []).map((r) => String(r.org_id))
}

export async function assertUserCanUseOrg(
  admin: SupabaseClient,
  userId: string,
  orgId: string | null | undefined
): Promise<string | null> {
  if (!orgId) return null
  const ids = await listBillableOrgIds(admin, userId)
  if (!ids.includes(orgId)) {
    throw new Error('Not allowed to bill under that organization')
  }
  return orgId
}
