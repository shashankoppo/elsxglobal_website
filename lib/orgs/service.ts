import type { SupabaseClient } from '@supabase/supabase-js'
import { slugifyOrgName } from '@/lib/orgs/slug'
import type { OrgMemberRole } from '@/lib/orgs/types'

const ORG_SELECT = 'id, name, slug, billing_email, gst_number, status, created_by, created_at, updated_at'
const MEMBER_SELECT = 'id, org_id, user_id, role, status, invited_email, created_at'
const MEMBERSHIP_SELECT = `${MEMBER_SELECT}, organizations(${ORG_SELECT})`

type AuthAdmin = {
  getUserById: (id: string) => Promise<{ data: { user: { app_metadata?: Record<string, unknown> } | null } }>
  updateUserById: (
    id: string,
    attrs: { app_metadata: Record<string, unknown> },
  ) => Promise<unknown>
  listUsers: (opts: { page: number; perPage: number }) => Promise<{
    data: { users: Array<{ id: string; email?: string | null }> }
  }>
}

function authAdmin(client: SupabaseClient): AuthAdmin | null {
  const admin = (client.auth as { admin?: AuthAdmin }).admin
  if (!admin?.getUserById || !admin.updateUserById) return null
  return admin
}

/**
 * GoTrue app_metadata writes require the admin API. Portal callers use a
 * user-scoped client, so this is a no-op there. Admin routes still pass a
 * service-role client and keep tenant_id / org_id in sync.
 */
async function syncOrgAppMetadata(client: SupabaseClient, userId: string, orgId: string) {
  const admin = authAdmin(client)
  if (!admin) return
  try {
    const { data: userRes } = await admin.getUserById(userId)
    if (!userRes.user) return
    await admin.updateUserById(userId, {
      app_metadata: {
        ...(userRes.user.app_metadata || {}),
        tenant_id: orgId,
        org_id: orgId,
      },
    })
  } catch {
    // Membership tables remain the source of truth for org IAM.
  }
}

async function lookupUserIdByEmail(client: SupabaseClient, email: string): Promise<string | null> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback')
    const found = await withPgClient(async (pg: { query: (sql: string, params: string[]) => Promise<{ rows?: Array<{ id?: string }> }> }) => {
      const res = await pg.query(
        `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
        [email],
      )
      return (res.rows?.[0]?.id as string | undefined) || null
    })
    if (found) return found
  } catch {
    // Fall through to GoTrue admin listing when a privileged client is present.
  }

  const admin = authAdmin(client)
  if (!admin?.listUsers) return null
  try {
    for (let page = 1; page <= 25; page += 1) {
      const { data: users } = await admin.listUsers({ page, perPage: 200 })
      const found = users.users.find((u) => (u.email || '').toLowerCase() === email)?.id
      if (found) return found
      if ((users.users || []).length < 200) break
    }
    return null
  } catch {
    return null
  }
}

export async function createOrganization(
  client: SupabaseClient,
  input: {
    name: string
    billingEmail?: string | null
    gstNumber?: string | null
    createdBy: string
  },
) {
  const name = input.name.trim()
  if (name.length < 2) throw new Error('Organization name required')

  let slug = slugifyOrgName(name)
  const { data: clash } = await client.from('organizations').select('id').eq('slug', slug).maybeSingle()
  if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`

  const insertOrg = async (nextSlug: string) =>
    client
      .from('organizations')
      .insert({
        name,
        slug: nextSlug,
        billing_email: input.billingEmail || null,
        gst_number: input.gstNumber || null,
        status: 'active',
        created_by: input.createdBy,
      })
      .select(ORG_SELECT)
      .single()

  let { data: org, error } = await insertOrg(slug)
  if (error || !org) {
    slug = `${slugifyOrgName(name)}-${Date.now().toString(36).slice(-4)}`
    const retry = await insertOrg(slug)
    org = retry.data
    error = retry.error
  }
  if (error || !org) throw new Error('Failed to create organization')

  const { error: memErr } = await client.from('organization_members').insert({
    org_id: org.id,
    user_id: input.createdBy,
    role: 'owner',
    status: 'active',
    invited_by: input.createdBy,
  })
  if (memErr) throw new Error('Failed to create organization')

  await client.from('iam_bindings').upsert(
    {
      user_id: input.createdBy,
      entity_type: 'organization',
      entity_id: org.id,
      role: 'owner',
      granted_by: input.createdBy,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' },
  )

  await syncOrgAppMetadata(client, input.createdBy, org.id)

  return org
}

export async function inviteOrgMember(
  client: SupabaseClient,
  input: {
    orgId: string
    email: string
    role: OrgMemberRole
    invitedBy: string
  },
) {
  const email = input.email.trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Valid email required')
  if (!['owner', 'operator', 'billing', 'viewer'].includes(input.role)) {
    throw new Error('Invalid role')
  }

  const userId = await lookupUserIdByEmail(client, email)
  if (!userId) {
    const saved = await saveOrgEmailInvite(client, {
      orgId: input.orgId,
      email,
      role: input.role,
      invitedBy: input.invitedBy,
    })
    return saved
  }

  const { data: existing } = await client
    .from('organization_members')
    .select('id, status')
    .eq('org_id', input.orgId)
    .eq('user_id', userId)
    .maybeSingle()
  if (existing?.status === 'active') throw new Error('Invitee is already an active member')

  const { data: member, error } = await client
    .from('organization_members')
    .upsert(
      {
        org_id: input.orgId,
        user_id: userId,
        role: input.role,
        invited_email: email,
        status: 'pending',
        invited_by: input.invitedBy,
      },
      { onConflict: 'org_id,user_id' },
    )
    .select(MEMBER_SELECT)
    .single()
  if (error || !member) throw new Error('Invite failed')

  return member
}

export async function listPendingOrgInvites(client: SupabaseClient, userId: string) {
  const { data } = await client
    .from('organization_members')
    .select(MEMBERSHIP_SELECT)
    .eq('user_id', userId)
    .eq('status', 'pending')
  return data || []
}

async function saveOrgEmailInvite(
  client: SupabaseClient,
  input: {
    orgId: string
    email: string
    role: OrgMemberRole
    invitedBy: string
  },
) {
  const { data: existing } = await client
    .from('organization_email_invites')
    .select('id, status')
    .eq('org_id', input.orgId)
    .eq('email', input.email)
    .maybeSingle()
  if (existing?.status === 'pending') throw new Error('Invite failed')

  const { data: row, error } = await client
    .from('organization_email_invites')
    .upsert(
      {
        org_id: input.orgId,
        email: input.email,
        role: input.role,
        invited_by: input.invitedBy,
        status: 'pending',
      },
      { onConflict: 'org_id,email' },
    )
    .select('id, org_id, email, role, status, created_at')
    .single()
  if (error || !row) throw new Error('Invite failed')
  return {
    id: String(row.id),
    org_id: String(row.org_id),
    user_id: '',
    role: String(row.role),
    status: 'pending',
    invited_email: String(row.email),
    created_at: row.created_at,
  }
}

export async function claimOrgEmailInvites(client: SupabaseClient, userId: string, email: string) {
  const normalized = email.trim().toLowerCase()
  if (!normalized.includes('@')) return
  const { data: pending } = await client
    .from('organization_email_invites')
    .select('id, org_id, email, role, invited_by')
    .eq('status', 'pending')
  for (const invite of pending || []) {
    if (String(invite.email || '').toLowerCase() !== normalized) continue
    await client.from('organization_members').upsert(
      {
        org_id: invite.org_id,
        user_id: userId,
        role: invite.role,
        invited_email: invite.email,
        status: 'pending',
        invited_by: invite.invited_by,
      },
      { onConflict: 'org_id,user_id' },
    )
    await client
      .from('organization_email_invites')
      .update({ status: 'claimed' })
      .eq('id', invite.id)
  }
}

export async function listOrgEmailInvites(client: SupabaseClient, orgId: string) {
  const { data, error } = await client
    .from('organization_email_invites')
    .select('id, org_id, email, role, status, created_at')
    .eq('org_id', orgId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error || !data) return []
  return data.map((row) => ({
    id: `email:${String(row.id)}`,
    org_id: String(row.org_id),
    user_id: '',
    role: String(row.role),
    status: 'pending',
    invited_email: String(row.email),
    created_at: row.created_at,
  }))
}

export async function cancelOrgEmailInvite(client: SupabaseClient, orgId: string, inviteId: string) {
  const id = inviteId.startsWith('email:') ? inviteId.slice(6) : inviteId
  const { data, error } = await client
    .from('organization_email_invites')
    .update({ status: 'cancelled' })
    .eq('id', id)
    .eq('org_id', orgId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()
  if (error || !data) throw new Error('Member not found')
  return { ok: true }
}

export async function acceptOrgInvite(
  client: SupabaseClient,
  input: { orgId: string; userId: string },
) {
  const { data: pending } = await client
    .from('organization_members')
    .select(MEMBER_SELECT)
    .eq('org_id', input.orgId)
    .eq('user_id', input.userId)
    .eq('status', 'pending')
    .maybeSingle()
  if (!pending) throw new Error('Invite not found')

  const { data: member, error } = await client
    .from('organization_members')
    .update({ status: 'active' })
    .eq('id', pending.id)
    .eq('user_id', input.userId)
    .eq('status', 'pending')
    .select(MEMBER_SELECT)
    .single()
  if (error || !member) throw new Error('Invite accept failed')

  await client.from('iam_bindings').upsert(
    {
      user_id: input.userId,
      entity_type: 'organization',
      entity_id: input.orgId,
      role: pending.role,
      granted_by: input.userId,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' },
  )
  await syncOrgAppMetadata(client, input.userId, input.orgId)
  return member
}

export async function declineOrgInvite(
  client: SupabaseClient,
  input: { orgId: string; userId: string },
) {
  const { error } = await client
    .from('organization_members')
    .update({ status: 'declined' })
    .eq('org_id', input.orgId)
    .eq('user_id', input.userId)
    .eq('status', 'pending')
  if (error) throw new Error('Invite decline failed')
  return { ok: true }
}

export async function listUserOrganizations(client: SupabaseClient, userId: string) {
  const { data: memberships } = await client
    .from('organization_members')
    .select(MEMBERSHIP_SELECT)
    .eq('user_id', userId)
    .eq('status', 'active')
  return memberships || []
}

export async function listOrgMembers(client: SupabaseClient, orgId: string) {
  const { data, error } = await client
    .from('organization_members')
    .select(MEMBER_SELECT)
    .eq('org_id', orgId)
    .in('status', ['active', 'pending'])
    .order('created_at', { ascending: true })
  if (error) throw new Error('Unable to load members')
  const pendingEmail = await listOrgEmailInvites(client, orgId)
  return [...(data || []), ...pendingEmail]
}

export async function updateOrgMemberRole(
  client: SupabaseClient,
  input: { orgId: string; memberId: string; role: OrgMemberRole; actorUserId: string },
) {
  if (!['owner', 'operator', 'billing', 'viewer'].includes(input.role)) {
    throw new Error('Invalid role')
  }
  const { data: target } = await client
    .from('organization_members')
    .select('id, user_id, role, status')
    .eq('id', input.memberId)
    .eq('org_id', input.orgId)
    .maybeSingle()
  if (!target || target.status !== 'active') throw new Error('Member not found')

  if (target.role === 'owner' && input.role !== 'owner') {
    const { data: owners } = await client
      .from('organization_members')
      .select('id')
      .eq('org_id', input.orgId)
      .eq('status', 'active')
      .eq('role', 'owner')
    if ((owners || []).length <= 1) {
      throw new Error('Cannot demote the last owner')
    }
  }

  const { data: member, error } = await client
    .from('organization_members')
    .update({ role: input.role })
    .eq('id', input.memberId)
    .eq('org_id', input.orgId)
    .select(MEMBER_SELECT)
    .single()
  if (error || !member) throw new Error('Role update failed')

  await client.from('iam_bindings').upsert(
    {
      user_id: target.user_id,
      entity_type: 'organization',
      entity_id: input.orgId,
      role: input.role,
      granted_by: input.actorUserId,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' },
  )
  return member
}

export async function removeOrgMember(
  client: SupabaseClient,
  input: { orgId: string; memberId: string },
) {
  const { data: target } = await client
    .from('organization_members')
    .select('id, user_id, role, status')
    .eq('id', input.memberId)
    .eq('org_id', input.orgId)
    .maybeSingle()
  if (!target || !['active', 'pending'].includes(String(target.status))) throw new Error('Member not found')

  if (target.status === 'active' && target.role === 'owner') {
    const { data: owners } = await client
      .from('organization_members')
      .select('id')
      .eq('org_id', input.orgId)
      .eq('status', 'active')
      .eq('role', 'owner')
    if ((owners || []).length <= 1) {
      throw new Error('Cannot remove the last owner')
    }
  }

  const { error } = await client
    .from('organization_members')
    .update({ status: 'removed' })
    .eq('id', input.memberId)
    .eq('org_id', input.orgId)
  if (error) throw new Error('Remove failed')

  await client
    .from('iam_bindings')
    .delete()
    .eq('user_id', target.user_id)
    .eq('entity_type', 'organization')
    .eq('entity_id', input.orgId)

  return { ok: true, userId: target.user_id }
}

export async function renameOrganization(
  client: SupabaseClient,
  input: { orgId: string; name: string; billingEmail?: string | null; gstNumber?: string | null },
) {
  const name = input.name.trim()
  if (name.length < 2) throw new Error('Organization name required')
  const { data, error } = await client
    .from('organizations')
    .update({
      name,
      billing_email: input.billingEmail ?? undefined,
      gst_number: input.gstNumber ?? undefined,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.orgId)
    .select(ORG_SELECT)
    .maybeSingle()
  if (error || !data) throw new Error('Failed to update organization')
  return data
}

export async function archiveOrganization(client: SupabaseClient, orgId: string) {
  const { data, error } = await client
    .from('organizations')
    .update({ status: 'archived', updated_at: new Date().toISOString() })
    .eq('id', orgId)
    .select(ORG_SELECT)
    .maybeSingle()
  if (error || !data) throw new Error('Failed to update organization')
  return data
}

export async function leaveOrganization(
  client: SupabaseClient,
  input: { orgId: string; userId: string },
) {
  const membership = await client
    .from('organization_members')
    .select('id, role, status')
    .eq('org_id', input.orgId)
    .eq('user_id', input.userId)
    .eq('status', 'active')
    .maybeSingle()
  if (!membership.data) throw new Error('Member not found')
  if (membership.data.role === 'owner') {
    const { data: owners } = await client
      .from('organization_members')
      .select('id')
      .eq('org_id', input.orgId)
      .eq('status', 'active')
      .eq('role', 'owner')
    if ((owners || []).length <= 1) throw new Error('Cannot remove the last owner')
  }
  return removeOrgMember(client, { orgId: input.orgId, memberId: membership.data.id })
}
