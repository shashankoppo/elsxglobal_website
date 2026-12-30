import { requireAuth } from '@/lib/supabase/auth-helpers'
import { emitMailEvent } from '@/lib/mail'
import { ok, err } from '@/lib/core/api-response'
import { CUSTOMER_TICKET_SELECT, insertSupportTicket, toCustomerTicket, type SupportTicketRow } from '@/lib/support/tickets'
import { callerMayOperateSupportOwner, listAccessibleOwnerIds, listCompanySeatGrants } from '@/lib/portal/serviceAccess'
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic'

async function deskGet() {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response

  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId)
  let { data, error } = await auth.supabase
    .from('support_tickets')
    .select(CUSTOMER_TICKET_SELECT)
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false })
    .limit(200)

  if (error && /service_id/i.test(String(error.message || ''))) {
    const retry = await auth.supabase
      .from('support_tickets')
      .select('id, user_id, user_email, title, subject, message, description, status, priority, category, created_at, updated_at, first_response_at, resolved_at, csat_score, csat_comment')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(200)
    data = (retry.data || []) as typeof data
    error = retry.error
  }

  if (error) {
    return err('TICKET_LIST_FAILED', 'Support tickets could not be loaded', { status: 500 })
  }

  const tickets = ((data || []) as SupportTicketRow[]).map(toCustomerTicket)
  const grants = await listCompanySeatGrants(auth.supabase, auth.userId)
  const operatorOwners = grants.filter((row) => row.role === 'operator').map((row) => row.ownerId)
  const operableOwners = [
    { ownerId: auth.userId, label: 'My account' },
    ...operatorOwners.map((ownerId) => ({ ownerId, label: `Company ${ownerId.slice(0, 8)}` })),
  ]
  const defaultOwnerId = operatorOwners.length === 1 ? operatorOwners[0] : auth.userId
  return ok({ tickets, operableOwners, defaultOwnerId })
}

async function deskPost(request: Request) {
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

    const requestedOwner = String(body.owner_id || body.ownerId || '').trim()
    const ownerId = requestedOwner || auth.userId
    if (!(await callerMayOperateSupportOwner(auth.supabase, auth.userId, ownerId))) {
      return err('FORBIDDEN', 'Operator seat required to open a ticket on this account', { status: 403 })
    }

    const serviceId = String(body.service_id || body.serviceId || '').trim()
    if (serviceId) {
      const { resolveCustomerServiceAccess } = await import('@/lib/portal/serviceAccess')
      const { data: service } = await auth.supabase
        .from('hosting_services')
        .select('id, user_id')
        .eq('id', serviceId)
        .maybeSingle()
      if (!service) {
        return err('NOT_FOUND', 'That service is not on this account', { status: 404 })
      }
      const access = await resolveCustomerServiceAccess(auth.supabase, service as Record<string, unknown>, auth.userId)
      if (!access.allowed || !access.mayRead) {
        return err('NOT_FOUND', 'That service is not on this account', { status: 404 })
      }
    }

    let ownerEmail = auth.user.email || null
    if (ownerId !== auth.userId) {
      try {
        const { withPgClient } = await import('@/lib/db/pgFallback')
        const found = await withPgClient(async (client) => {
          const res = await client.query(`SELECT email FROM auth.users WHERE id = $1::uuid`, [ownerId])
          return String(res.rows?.[0]?.email || '')
        })
        if (found) ownerEmail = found
      } catch {
        /* keep the signed-in seat email if the owner lookup is unavailable */
      }
    }

    const created = await insertSupportTicket(auth.supabase, {
      userId: ownerId,
      userEmail: ownerEmail,
      subject: title,
      description: message,
      priority,
      serviceId: serviceId || null,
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
      userId: ownerId,
      type: 'support',
      title: 'Support ticket opened',
      message: title,
      severity: 'info',
      href: `/portal/support/${data.id}`,
      relatedType: 'ticket',
      relatedId: String(data.id),
    })
    if (ownerId !== auth.userId) {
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
    }

    return ok({ ticket: data })
  } catch (e) {
    console.error('[support]', e instanceof Error ? e.message : e)
    return err('TICKET_CREATE_FAILED', 'Failed to create ticket', { status: 500 })
  }
}

const handlers = withDeskEvents('portal.support', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
