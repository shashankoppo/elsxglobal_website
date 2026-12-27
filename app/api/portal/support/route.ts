import { requireAuth } from '@/lib/supabase/auth-helpers'
import { emitMailEvent } from '@/lib/mail'
import { ok, err } from '@/lib/core/api-response'
import { CUSTOMER_TICKET_SELECT, insertSupportTicket, toCustomerTicket, type SupportTicketRow } from '@/lib/support/tickets'
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess'

export const dynamic = 'force-dynamic'

export async function GET() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
  const { data, error } = await auth.supabase
    .from('support_tickets')
    .select(CUSTOMER_TICKET_SELECT)
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) {
    return err('TICKET_LIST_FAILED', 'Support tickets could not be loaded', { status: 500 })
  }

  const tickets = ((data || []) as SupportTicketRow[]).map(toCustomerTicket)
  return ok({ tickets })
}

export async function POST(request: Request) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    const title = String(body.title || body.subject || '').trim()
    const message = String(body.message || body.description || '').trim()
    const priority = String(body.priority || 'medium').trim() || 'medium'
    if (title.length < 3 || message.length < 8) {
      return err('VALIDATION_ERROR', 'Title and message are required', { status: 400 })
    }

    const created = await insertSupportTicket(auth.supabase, {
      userId: auth.userId,
      userEmail: auth.user.email || null,
      subject: title,
      description: message,
      priority,
    })

    if (created.failed || !created.ticket) {
      return err('TICKET_CREATE_FAILED', 'Failed to create ticket', { status: 500 })
    }

    const data = created.ticket

    if (auth.user.email) {
      void emitMailEvent('ticket_created', {
        to: auth.user.email,
        ticketId: String(data.id),
        subject: title,
      })
    }

    const { notifyUser } = await import('@/lib/notifications')
    void notifyUser({
      userId: auth.userId,
      type: 'support',
      title: 'Support ticket opened',
      message: title,
      severity: 'info',
      href: `/portal/support/${data.id}`,
      relatedType: 'ticket',
      relatedId: String(data.id),
    })

    return ok({ ticket: data })
  } catch (e) {
    console.error('[support]', e instanceof Error ? e.message : e)
    return err('TICKET_CREATE_FAILED', 'Failed to create ticket', { status: 500 })
  }
}
