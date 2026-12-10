export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { createClient } from '@supabase/supabase-js'
import { ok, err } from '@/lib/core/api-response'
import { createOrganization, inviteOrgMember, listUserOrganizations } from '@/lib/orgs'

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
    if (action === 'invite') {
      const member = await inviteOrgMember(admin, {
        orgId: String(body.org_id || ''),
        email: String(body.email || ''),
        role: String(body.role || 'viewer') as 'owner' | 'operator' | 'billing' | 'viewer',
        invitedBy: auth.userId,
      })
      return ok({ member })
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
