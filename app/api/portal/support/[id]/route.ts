import { requireAuth } from '@/lib/supabase/auth-helpers'
import { ok, err } from '@/lib/core/api-response'
import {
  insertTicketReply,
  CUSTOMER_TICKET_SELECT,
  isTicketId,
  nextStatusAfterCustomerReply,
  normalizeReply,
  toCustomerTicket,
  type SupportTicketRow,
} from '@/lib/support/tickets'
import { callerMayOperateSupportOwner, listAccessibleOwnerIds } from '@/lib/portal/serviceAccess'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


const CUSTOMER_REPLY_SELECT = 'id, ticket_id, user_id, message, sender_type, is_staff, created_at'

export const dynamic = 'force-dynamic'

async function loadOwnTicket(
  auth: { supabase: { from: (t: string) => any /* PostgREST builder — TODO: generate types */ }; userId: string },
  id: string
) {
  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
  const { data, error } = await auth.supabase
    .from('support_tickets')
    .select(CUSTOMER_TICKET_SELECT)
    .eq('id', id)
    .in('user_id', ownerIds)
    .maybeSingle()
  if (error || !data) return null
  return toCustomerTicket(data as SupportTicketRow)
}

async function deskGet(_request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const id = String(params.id || '')
  if (!isTicketId(id)) return err('NOT_FOUND', 'Ticket not found', { status: 404 })

  const ticket = await loadOwnTicket(auth, id)
  if (!ticket) return err('NOT_FOUND', 'Ticket not found', { status: 404 })

  const { data: replies, error } = await auth.supabase
    .from('ticket_replies')
    .select(CUSTOMER_REPLY_SELECT)
    .eq('ticket_id', id)
    .order('created_at', { ascending: true })

  if (error) {
    return err('TICKET_LOAD_FAILED', 'Ticket conversation could not be loaded', { status: 500 })
  }

  const { data: attachments } = await auth.supabase
    .from('ticket_attachments')
    .select('id, file_name, content_type, byte_size, created_at')
    .eq('ticket_id', id)
    .order('created_at', { ascending: false })
    .limit(20)

  return ok({
    ticket,
    replies: ((replies || []) as SupportTicketRow[]).map(normalizeReply),
    attachments: attachments || [],
  })
}

async function deskPost(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const id = String(params.id || '')
  if (!isTicketId(id)) return err('NOT_FOUND', 'Ticket not found', { status: 404 })

  const ticket = await loadOwnTicket(auth, id)
  if (!ticket) return err('NOT_FOUND', 'Ticket not found', { status: 404 })

  if (String(ticket.status).toLowerCase() === 'closed') {
    return err('TICKET_CLOSED', 'This ticket is closed. Open a new ticket if you still need help.', { status: 409 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return err('BAD_REQUEST', 'Invalid JSON', { status: 400 })
  }

  const ownerId = String(ticket.user_id || '')
  if (!(await callerMayOperateSupportOwner(auth.supabase, auth.userId, ownerId))) {
    return err('FORBIDDEN', 'This seat can read the ticket. Replies need an operator seat.', { status: 403 })
  }

  const message = String(body.message || body.reply || '').trim()
  if (message.length < 2) {
    return err('VALIDATION_ERROR', 'Reply message is required', { status: 400 })
  }

  const inserted = await insertTicketReply(auth.supabase, {
    ticketId: id,
    userId: auth.userId,
    message,
    senderType: 'user',
    senderEmail: auth.user.email || null,
  })

  if (inserted.failed || !inserted.reply) {
    return err('REPLY_FAILED', 'Reply could not be saved', { status: 500 })
  }

  const nextStatus = nextStatusAfterCustomerReply(String(ticket.status))
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (nextStatus) {
    updates.status = nextStatus
    updates.resolved_at = null
  }
  await auth.supabase.from('support_tickets').update(updates).eq('id', id).eq('user_id', ownerId)

  try {
    const { emitMailEvent, staffOpsInbox } = await import('@/lib/mail')
    const { ticketTitle } = await import('@/lib/support/tickets')
    await emitMailEvent('ticket_customer_replied', {
      to: staffOpsInbox(),
      ticketId: id,
      subject: ticketTitle(ticket as never),
      replyPreview: message.slice(0, 400),
      href: '/admin/tickets/',
    })
  } catch {
    /* reply is stored; staff inbox mail retries from the outbox */
  }

  return ok({ reply: inserted.reply, status: nextStatus || ticket.status })
}

const handlers = withDeskEvents('portal.support', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
