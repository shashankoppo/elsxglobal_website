import type { SupabaseClient } from '@supabase/supabase-js'
import { slugifyOrgName } from '@/lib/orgs/slug'
import type { OrgMemberRole } from '@/lib/orgs/types'

export async function createOrganization(
  admin: SupabaseClient,
  input: {
    name: string
    billingEmail?: string | null
    gstNumber?: string | null
    createdBy: string
  }
) {
  const name = input.name.trim()
  if (name.length < 2) throw new Error('Organization name required')

  let slug = slugifyOrgName(name)
  const { data: clash } = await admin.from('organizations').select('id').eq('slug', slug).maybeSingle()
  if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`

  const { data: org, error } = await admin
    .from('organizations')
    .insert({
      name,
      slug,
      billing_email: input.billingEmail || null,
      gst_number: input.gstNumber || null,
      status: 'active',
      created_by: input.createdBy,
    })
    .select('*')
    .single()
  if (error || !org) throw new Error(error?.message || 'Failed to create organization')

  const { error: memErr } = await admin.from('organization_members').insert({
    org_id: org.id,
    user_id: input.createdBy,
    role: 'owner',
    status: 'active',
    invited_by: input.createdBy,
  })
  if (memErr) throw new Error(memErr.message)

  // Mirror IAM binding + tenant for cloud routes
  await admin.from('iam_bindings').upsert(
    {
      user_id: input.createdBy,
      entity_type: 'organization',
      entity_id: org.id,
      role: 'owner',
      granted_by: input.createdBy,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' }
  )

  const { data: userRes } = await admin.auth.admin.getUserById(input.createdBy)
  if (userRes.user) {
    await admin.auth.admin.updateUserById(input.createdBy, {
      app_metadata: {
        ...(userRes.user.app_metadata || {}),
        tenant_id: org.id,
        org_id: org.id,
      },
    })
  }

  return org
}

export async function inviteOrgMember(
  admin: SupabaseClient,
  input: {
    orgId: string
    email: string
    role: OrgMemberRole
    invitedBy: string
  }
) {
  const email = input.email.trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Valid email required')
  if (!['owner', 'operator', 'billing', 'viewer'].includes(input.role)) {
    throw new Error('Invalid role')
  }

  let userId: string | null = null
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback')
    userId = await withPgClient(async (client: { query: Function }) => {
      const res = await client.query(
        `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
        [email]
      )
      return res.rows?.[0]?.id || null
    })
  } catch {
    const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    userId = users.users.find((u) => (u.email || '').toLowerCase() === email)?.id || null
  }
  if (!userId) throw new Error('Invitee must already have a portal account')

  const { data: member, error } = await admin
    .from('organization_members')
    .upsert(
      {
        org_id: input.orgId,
        user_id: userId,
        role: input.role,
        invited_email: email,
        status: 'active',
        invited_by: input.invitedBy,
      },
      { onConflict: 'org_id,user_id' }
    )
    .select('*')
    .single()
  if (error) throw new Error(error.message)

  await admin.from('iam_bindings').upsert(
    {
      user_id: userId,
      entity_type: 'organization',
      entity_id: input.orgId,
      role: input.role,
      granted_by: input.invitedBy,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' }
  )

  const { data: userRes } = await admin.auth.admin.getUserById(userId)
  if (userRes.user) {
    await admin.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...(userRes.user.app_metadata || {}),
        tenant_id: input.orgId,
        org_id: input.orgId,
      },
    })
  }

  return member
}

export async function listUserOrganizations(admin: SupabaseClient, userId: string) {
  const { data: memberships } = await admin
    .from('organization_members')
    .select('*, organizations(*)')
    .eq('user_id', userId)
    .eq('status', 'active')
  return memberships || []
}
