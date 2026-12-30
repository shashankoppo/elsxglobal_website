export const dynamic = 'force-dynamic'

import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import { recordTicketCsat } from '@/lib/support/macros'
import { isTicketId } from '@/lib/support/tickets'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


async function deskPost(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }

  const ticketId = String(body.ticket_id || body.ticketId || '')
  if (!isTicketId(ticketId)) {
    return err('NOT_FOUND', 'Ticket not found', { status: 404 })
  }

  try {
    const data = await recordTicketCsat(auth.supabase, {
      ticketId,
      userId: auth.userId,
      score: Number(body.score),
      comment: body.comment ? String(body.comment) : null,
    })
    return ok({ ticket: data })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'CSAT failed'
    const safe =
      message === 'Ticket not found' || message === 'CSAT is only available after the ticket is resolved'
        ? message
        : 'Could not save rating'
    return err('CSAT_ERROR', safe, { status: 400 })
  }
}

const handlers = withDeskEvents('portal.support', { POST: deskPost });
export const POST = handlers.POST;
