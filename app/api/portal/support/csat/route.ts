export const dynamic = 'force-dynamic'

import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import { recordTicketCsat } from '@/lib/support/macros'

function service() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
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

  try {
    const data = await recordTicketCsat(admin, {
      ticketId: String(body.ticket_id || body.ticketId || ''),
      userId: auth.userId,
      score: Number(body.score),
      comment: body.comment ? String(body.comment) : null,
    })
    return ok({ ticket: data })
  } catch (e) {
    return err('CSAT_ERROR', e instanceof Error ? e.message : 'CSAT failed', { status: 400 })
  }
}
