export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { createClient } from '@supabase/supabase-js'
import { ok, err } from '@/lib/core/api-response'
import {
  createOrganization,
  inviteOrgMember,
  listUserOrganizations,
  listOrgMembers,
  updateOrgMemberRole,
  removeOrgMember,
} from '@/lib/orgs'

function service() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
}

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const admin = service()
  if (!admin) return err('CONFIG', 'Server configuration error', { status: 500 })
  const memberships = await listUserOrganizations(admin, auth.userId)
  return ok({ memberships })
}

export async function POST(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const admin = service()
  if (!admin) return err('CONFIG', 'Server configuration error', { status: 500 })

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }

  const action = String(body.action || 'create')

  try {
    if (action === 'set_budget') {
      const orgId = String(body.org_id || '')
      const { canManageOrg } = await import('@/lib/orgs')
      const allowed = await canManageOrg(admin, orgId, auth.userId)
      if (!allowed) {
        return err('FORBIDDEN', 'Only org owners/operators can set budgets', { status: 403 })
      }
      const { upsertOrgBudget, evaluateOrgBudget } = await import('@/lib/billing/orgBudgets')
      const budget = await upsertOrgBudget(admin, {
        orgId,
        monthlyLimitPaise: Math.round(Number(body.monthly_limit_inr || 0) * 100),
        alertThresholdPercent: body.alert_threshold_percent != null
          ? Number(body.alert_threshold_percent)
          : 80,
        softBlock: Boolean(body.soft_block),
        createdBy: auth.userId,
      })
      const usage = await evaluateOrgBudget(admin, orgId)
      return ok({ budget, usage })
    }

    if (action === 'get_budget') {
      const orgId = String(body.org_id || '')
      const { getOrgBudget, evaluateOrgBudget } = await import('@/lib/billing/orgBudgets')
      const budget = await getOrgBudget(admin, orgId)
      const usage = orgId ? await evaluateOrgBudget(admin, orgId) : null
      return ok({ budget, usage })
    }

    if (action === 'invite') {
      const orgId = String(body.org_id || '')
      const { canInviteToOrg } = await import('@/lib/orgs')
      const allowed = await canInviteToOrg(admin, orgId, auth.userId)
      if (!allowed) {
        return err('FORBIDDEN', 'Only org owners/operators/billing can invite', { status: 403 })
      }
      const member = await inviteOrgMember(admin, {
        orgId,
        email: String(body.email || ''),
        role: String(body.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
        invitedBy: auth.userId,
      })
      const inviteEmail = String(body.email || '').trim().toLowerCase()
      if (inviteEmail) {
        const { emitMailEvent } = await import('@/lib/mail')
        void emitMailEvent('org_invite', {
          to: inviteEmail,
          subject: 'You were added to an ELSxGlobal organization',
          message:
            'A teammate invited you to an agency organization. Sign in to Portal → Agency / Org to see shared seats.',
          href: '/portal/organization',
        })
        const { notifyUser } = await import('@/lib/notifications')
        if (member?.user_id) {
          void notifyUser({
            userId: String(member.user_id),
            type: 'system',
            title: 'Organization invite',
            message: 'You were added to an agency organization.',
            href: '/portal/organization',
            severity: 'info',
          })
        }
      }
      return ok({ member })
    }

    if (action === 'list_members') {
      const orgId = String(body.org_id || '')
      const { getOrgMembership } = await import('@/lib/orgs')
      const membership = await getOrgMembership(admin, orgId, auth.userId)
      if (!membership) {
        return err('FORBIDDEN', 'Not a member of this organization', { status: 403 })
      }
      const members = await listOrgMembers(admin, orgId)
      return ok({ members })
    }

    if (action === 'update_member_role') {
      const orgId = String(body.org_id || '')
      const { getOrgMembership } = await import('@/lib/orgs')
      const actor = await getOrgMembership(admin, orgId, auth.userId)
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can change roles', { status: 403 })
      }
      const member = await updateOrgMemberRole(admin, {
        orgId,
        memberId: String(body.member_id || ''),
        role: String(body.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
        actorUserId: auth.userId,
      })
      return ok({ member })
    }

    if (action === 'remove_member') {
      const orgId = String(body.org_id || '')
      const { getOrgMembership } = await import('@/lib/orgs')
      const actor = await getOrgMembership(admin, orgId, auth.userId)
      if (!actor || actor.role !== 'owner') {
        return err('FORBIDDEN', 'Only org owners can remove members', { status: 403 })
      }
      const result = await removeOrgMember(admin, {
        orgId,
        memberId: String(body.member_id || ''),
      })
      return ok(result)
    }

    const org = await createOrganization(admin, {
      name: String(body.name || ''),
      billingEmail: (body.billing_email as string) || auth.user.email || null,
      gstNumber: (body.gst_number as string) || null,
      createdBy: auth.userId,
    })
    return ok({ organization: org })
  } catch (e) {
    return err('ORG_ERROR', e instanceof Error ? e.message : 'Organization action failed', {
      status: 400,
    })
  }
}
