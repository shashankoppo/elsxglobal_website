/**
 * Support ticket field normalization and persist helpers.
 * Production schema historically used subject/description; some writers used title/message.
 * Reads always expose both aliases. Writes try the full row, then canonical columns.
 */

export type SupportTicketRow = Record<string, unknown>

export type NormalizedTicket = SupportTicketRow & {
  id: string
  title: string
  subject: string
  message: string
  description: string
  status: string
  priority: string
  user_email: string | null
  assigned_to: string | null
}

export type NormalizedReply = {
  id: string
  ticket_id: string
  user_id: string | null
  message: string
  sender_type: string
  is_staff: boolean
  created_at: string | null
}

const PRIORITIES = new Set(['low', 'medium', 'normal', 'high', 'critical', 'urgent'])
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type SbClient = {
  from: (table: string) => any /* PostgREST builder — TODO: generate types */
}

export function isTicketId(value: string): boolean {
  return UUID_RE.test(value)
}

export function sanitizePriority(value: unknown): string {
  const priority = String(value || 'medium').trim().toLowerCase()
  return PRIORITIES.has(priority) ? priority : 'medium'
}

export function ticketTitle(row: SupportTicketRow | null | undefined): string {
  if (!row) return 'Support ticket'
  const title = String(row.title || row.subject || '').trim()
  return title || 'Support ticket'
}

export function ticketBody(row: SupportTicketRow | null | undefined): string {
  if (!row) return ''
  return String(row.message || row.description || '').trim()
}

export function normalizeTicket(row: SupportTicketRow): NormalizedTicket {
  const title = ticketTitle(row)
  const body = ticketBody(row)
  return {
    ...row,
    id: String(row.id || ''),
    title,
    subject: title,
    message: body,
    description: body,
    status: String(row.status || 'open'),
    priority: String(row.priority || 'medium'),
    user_email: row.user_email ? String(row.user_email) : null,
    assigned_to: row.assigned_to ? String(row.assigned_to) : null,
  }
}

/** Customer-visible ticket fields. Staff-only columns stay off the portal payload. */
export const CUSTOMER_TICKET_SELECT =
  'id, user_id, user_email, title, subject, message, description, status, priority, category, service_id, created_at, updated_at, first_response_at, resolved_at, csat_score, csat_comment'

export function toCustomerTicket(row: SupportTicketRow): NormalizedTicket {
  const ticket = normalizeTicket(row)
  const safe: Record<string, unknown> = { ...ticket }
  delete safe.internal_notes
  delete safe.staff_notes
  delete safe.assigned_to
  return safe as NormalizedTicket
}

export function normalizeReply(row: SupportTicketRow): NormalizedReply {
  const sender = String(row.sender_type || (row.is_staff ? 'admin' : 'user')).toLowerCase()
  const isStaff = sender === 'admin' || sender === 'staff' || Boolean(row.is_staff)
  return {
    id: String(row.id || ''),
    ticket_id: String(row.ticket_id || ''),
    user_id: row.user_id ? String(row.user_id) : null,
    message: String(row.message || ''),
    sender_type: isStaff ? 'admin' : 'user',
    is_staff: isStaff,
    created_at: row.created_at ? String(row.created_at) : null,
  }
}

export function ticketMatchesQuery(ticket: NormalizedTicket, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const hay = [
    ticket.title,
    ticket.subject,
    ticket.message,
    ticket.description,
    ticket.status,
    ticket.priority,
    ticket.user_email || '',
    ticket.assigned_to || '',
    ticket.id,
  ]
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

function writePayloads(input: {
  userId: string
  userEmail: string | null
  subject: string
  description: string
  priority: string
  serviceId?: string | null
}): Record<string, unknown>[] {
  const core = {
    user_id: input.userId,
    subject: input.subject,
    description: input.description,
    priority: input.priority,
    status: 'open',
    ...(input.serviceId ? { service_id: input.serviceId } : {}),
  }
  const titled = {
    ...core,
    title: input.subject,
    message: input.description,
  }
  const withEmail = input.userEmail
    ? [
        { ...titled, user_email: input.userEmail },
        { ...core, user_email: input.userEmail },
      ]
    : []
  return [...withEmail, titled, core, { user_id: input.userId, title: input.subject, message: input.description, priority: input.priority, status: 'open' }]
}

export async function insertSupportTicket(
  sb: SbClient,
  input: {
    userId: string
    userEmail?: string | null
    subject: string
    description: string
    priority?: string
    serviceId?: string | null
  }
): Promise<{ ticket: NormalizedTicket | null; failed: boolean }> {
  const subject = input.subject.trim()
  const description = input.description.trim()
  const priority = sanitizePriority(input.priority)
  const payloads = writePayloads({
    userId: input.userId,
    userEmail: input.userEmail || null,
    subject,
    description,
    priority,
    serviceId: input.serviceId && isTicketId(input.serviceId) ? input.serviceId : null,
  })

  for (const payload of payloads) {
    const { data, error } = await sb.from('support_tickets').insert(payload).select('*').single()
    if (!error && data) {
      return { ticket: normalizeTicket(data as SupportTicketRow), failed: false }
    }
  }
  if (input.serviceId) {
    const withoutLink = writePayloads({
      userId: input.userId,
      userEmail: input.userEmail || null,
      subject,
      description,
      priority,
    })
    for (const payload of withoutLink) {
      const { data, error } = await sb.from('support_tickets').insert(payload).select('*').single()
      if (!error && data) {
        return { ticket: normalizeTicket(data as SupportTicketRow), failed: false }
      }
    }
  }
  return { ticket: null, failed: true }
}

export async function insertTicketReply(
  sb: SbClient,
  input: {
    ticketId: string
    userId: string
    message: string
    senderType: 'user' | 'admin'
    senderEmail?: string | null
  }
): Promise<{ reply: NormalizedReply | null; failed: boolean }> {
  const message = input.message.trim()
  const payloads: Record<string, unknown>[] = [
    {
      ticket_id: input.ticketId,
      user_id: input.userId,
      sender_type: input.senderType,
      message,
      ...(input.senderEmail ? { sender_email: input.senderEmail } : {}),
    },
    {
      ticket_id: input.ticketId,
      user_id: input.userId,
      sender_type: input.senderType,
      message,
    },
    {
      ticket_id: input.ticketId,
      user_id: input.userId,
      message,
    },
  ]

  for (const payload of payloads) {
    const { data, error } = await sb.from('ticket_replies').insert(payload).select('*').single()
    if (!error && data) {
      return { reply: normalizeReply(data as SupportTicketRow), failed: false }
    }
  }
  return { reply: null, failed: true }
}

export function nextStatusAfterCustomerReply(status: string): string | null {
  const st = status.toLowerCase()
  if (st === 'closed') return null
  if (st === 'resolved' || st === 'answered' || st === 'pending') return 'open'
  return null
}
