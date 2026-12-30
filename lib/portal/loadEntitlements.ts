import { NextResponse } from 'next/server'
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege'
import { partnerOpsDeskOpen } from '@/lib/partners/ops'
import {
  categoriesFromOwnedRows,
  checkoutForApp,
  entitledAppIds,
  planIdsFromOwnedRows,
  type OwnedPlanRecord,
} from '@/lib/portal/entitlements'

type QueryClient = {
  from: (table: string) => any /* PostgREST builder — TODO: generate types */
  auth?: {
    getUser: () => Promise<{ data: { user: { id: string } | null } }>
  }
}
type Identity = {
  id: string
  app_metadata?: Record<string, unknown> | null
}

const ENTITLED_ORDER = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning']

function rows<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

export async function loadCustomerEntitlements(supabase: QueryClient, userId: string): Promise<Set<string>> {
  const ownerIds = [userId]
  const seats = await supabase
    .from('iam_bindings')
    .select('entity_id, role, status')
    .eq('user_id', userId)
    .eq('entity_type', 'customer')
    .limit(50)
  for (const row of rows<{ entity_id?: string; role?: string; status?: string }>(seats.data)) {
    const role = String(row.role || '').toLowerCase()
    const status = String(row.status || 'active').toLowerCase()
    const ownerId = String(row.entity_id || '')
    if ((role === 'operator' || role === 'viewer' || role === 'billing') && status === 'active' && ownerId && !ownerIds.includes(ownerId)) {
      ownerIds.push(ownerId)
    }
  }

  const [servicesPrimary, ordersPrimary, memberships, reseller, applications] = await Promise.all([
    supabase.from('hosting_services').select('plan_id, plan_name, tier, specs_json, status').in('user_id', ownerIds).limit(100),
    supabase.from('hosting_orders').select('plan_id, plan_name, plan_tier, notes, status').in('user_id', ownerIds).limit(100),
    supabase.from('organization_members').select('org_id').eq('user_id', userId).eq('status', 'active').limit(20),
    supabase.from('resellers').select('id, status').eq('user_id', userId).limit(1),
    supabase.from('partner_applications').select('program, status').eq('user_id', userId).limit(20),
  ])
  const services = servicesPrimary.error
    ? await supabase.from('hosting_services').select('plan_id, plan_name, tier, status').in('user_id', ownerIds).limit(100)
    : servicesPrimary
  const orders = ordersPrimary.error
    ? await supabase.from('hosting_orders').select('plan_id, plan_name, plan_tier, status').in('user_id', ownerIds).limit(100)
    : ordersPrimary

  const entitledOrders = rows<OwnedPlanRecord & { status?: string }>(orders.data).filter((row) =>
    ENTITLED_ORDER.includes(String(row.status || '')),
  )
  const ownedRows = [
    ...rows<OwnedPlanRecord>(services.data),
    ...entitledOrders,
  ]
  const planIds = planIdsFromOwnedRows(ownedRows)
  const categories = categoriesFromOwnedRows(ownedRows)
  const resellerRows = rows<{ id?: string; status?: string }>(reseller.data)
  const resellerStatus = resellerRows[0]?.status || null
  const partner = rows<{ program?: string; status?: string }>(applications.data).some((row) =>
    partnerOpsDeskOpen({
      program: String(row.program || ''),
      status: String(row.status || ''),
      resellerStatus,
    }),
  )

  return entitledAppIds({
    planIds,
    categories,
    orgMember: rows(memberships.data).length > 0,
    reseller: resellerRows.length > 0 || String(resellerStatus || '') === 'active',
    partner,
  })
}

export async function blockIfUnentitledApp(
  supabase: QueryClient,
  user: Identity | null,
  appId: string,
): Promise<NextResponse | null> {
  if (!user?.id) {
    return NextResponse.json({ error: 'Sign in required.', checkout: '/portal/login' }, { status: 401 })
  }
  if (isStaffAdminFromAppMetadata(user)) return null
  if (supabase.auth?.getUser) {
    const session = await supabase.auth.getUser()
    if (!session.data.user) return null
  }
  const entitled = await loadCustomerEntitlements(supabase, user.id)
  if (entitled.has(appId)) return null
  return NextResponse.json(
    {
      error: 'This module is not on your account. Purchase the matching plan before opening it.',
      checkout: checkoutForApp(appId),
    },
    { status: 402 },
  )
}
