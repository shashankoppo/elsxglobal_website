import type { SupabaseClient } from '@supabase/supabase-js'

export type SupportMacro = {
  id: string
  title: string
  body: string
  category: string | null
  active: boolean
}

export async function listSupportMacros(
  admin: SupabaseClient,
  opts?: { includeInactive?: boolean }
): Promise<SupportMacro[]> {
  let q = admin
    .from('support_macros')
    .select('id, title, body, category, active')
    .order('title', { ascending: true })
  if (!opts?.includeInactive) q = q.eq('active', true)
  const { data } = await q.limit(100)
  return (data || []) as SupportMacro[]
}

export async function upsertSupportMacro(
  admin: SupabaseClient,
  input: {
    id?: string
    title: string
    body: string
    category?: string | null
    active?: boolean
    createdBy?: string | null
  }
) {
  const title = input.title.trim()
  const body = input.body.trim()
  if (title.length < 2 || body.length < 4) throw new Error('Macro title/body too short')

  if (input.id) {
    const { data, error } = await admin
      .from('support_macros')
      .update({
        title,
        body,
        category: input.category || null,
        active: input.active !== false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*')
      .single()
    if (error) throw error
    return data
  }

  const { data, error } = await admin
    .from('support_macros')
    .insert({
      title,
      body,
      category: input.category || null,
      active: input.active !== false,
      created_by: input.createdBy || null,
    })
    .select('*')
    .single()
  if (error) throw error
  return data
}

export async function recordTicketCsat(
  admin: SupabaseClient,
  input: { ticketId: string; userId: string; score: number; comment?: string | null }
) {
  const score = Math.min(5, Math.max(1, Math.round(input.score)))
  const { data: ticket } = await admin
    .from('support_tickets')
    .select('id, user_id, status, resolved_at')
    .eq('id', input.ticketId)
    .maybeSingle()
  if (!ticket) {
    throw new Error('Ticket not found')
  }
  const { callerMayOperateSupportOwner } = await import('@/lib/portal/serviceAccess')
  if (!(await callerMayOperateSupportOwner(admin, input.userId, String(ticket.user_id)))) {
    throw new Error('Ticket not found')
  }
  const st = String(ticket.status || '').toLowerCase()
  if (!['resolved', 'closed'].includes(st) && !ticket.resolved_at) {
    throw new Error('CSAT is only available after the ticket is resolved')
  }

  const { data, error } = await admin
    .from('support_tickets')
    .update({
      csat_score: score,
      csat_comment: input.comment?.trim() || null,
      csat_submitted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.ticketId)
    .eq('user_id', String(ticket.user_id))
    .select('id, csat_score')
    .single()
  if (error) throw new Error('Could not save rating')
  return data
}
