import { describe, expect, it } from 'vitest'
import {
  insertSupportTicket,
  isTicketId,
  nextStatusAfterCustomerReply,
  normalizeReply,
  normalizeTicket,
  sanitizePriority,
  ticketMatchesQuery,
  toCustomerTicket,
} from '@/lib/support/tickets'

describe('support ticket normalization', () => {
  it('aliases subject/description and title/message', () => {
    const fromCanonical = normalizeTicket({
      id: '11111111-1111-4111-8111-111111111111',
      subject: 'Cannot SSH',
      description: 'Port 22 times out',
      status: 'open',
      priority: 'high',
    })
    expect(fromCanonical.title).toBe('Cannot SSH')
    expect(fromCanonical.message).toBe('Port 22 times out')

    const fromAlias = normalizeTicket({
      id: '11111111-1111-4111-8111-111111111111',
      title: 'Invoice copy',
      message: 'Need GST invoice for March',
    })
    expect(fromAlias.subject).toBe('Invoice copy')
    expect(fromAlias.description).toBe('Need GST invoice for March')
  })

  it('treats staff sender_type as staff even without is_staff', () => {
    const reply = normalizeReply({
      id: 'r1',
      ticket_id: 't1',
      sender_type: 'admin',
      message: 'Looking now',
    })
    expect(reply.is_staff).toBe(true)
    expect(reply.sender_type).toBe('admin')
  })

  it('filters tickets by email, assignee, and body', () => {
    const ticket = normalizeTicket({
      id: 'abcd1234-1111-4111-8111-111111111111',
      subject: 'DNS',
      description: 'A record missing',
      user_email: 'owner@example.com',
      assigned_to: 'ops@example.com',
    })
    expect(ticketMatchesQuery(ticket, 'owner@example.com')).toBe(true)
    expect(ticketMatchesQuery(ticket, 'ops@')).toBe(true)
    expect(ticketMatchesQuery(ticket, 'missing')).toBe(true)
    expect(ticketMatchesQuery(ticket, 'billing')).toBe(false)
  })

  it('validates ids and priorities without inventing values', () => {
    expect(isTicketId('11111111-1111-4111-8111-111111111111')).toBe(true)
    expect(isTicketId('not-a-uuid')).toBe(false)
    expect(sanitizePriority('CRITICAL')).toBe('critical')
    expect(sanitizePriority('nope')).toBe('medium')
  })

  it('reopens answered tickets on customer reply and blocks closed', () => {
    expect(nextStatusAfterCustomerReply('answered')).toBe('open')
    expect(nextStatusAfterCustomerReply('resolved')).toBe('open')
    expect(nextStatusAfterCustomerReply('closed')).toBeNull()
    expect(nextStatusAfterCustomerReply('open')).toBeNull()
  })
})

describe('support ticket persist fallbacks', () => {
  it('retries canonical columns when alias insert fails, then stops after success', async () => {
    const attempts: Record<string, unknown>[] = []
    const sb = {
      from: () => ({
        insert: (payload: Record<string, unknown>) => {
          attempts.push(payload)
          return {
            select: () => ({
              single: async () => {
                if ('title' in payload && !('subject' in payload)) {
                  return { data: null, error: { message: 'missing' } }
                }
                if ('title' in payload) {
                  return { data: null, error: { message: 'unknown column title' } }
                }
                return {
                  data: {
                    id: '11111111-1111-4111-8111-111111111111',
                    subject: payload.subject,
                    description: payload.description,
                    status: 'open',
                    priority: payload.priority,
                  },
                  error: null,
                }
              },
            }),
          }
        },
      }),
    }

    const result = await insertSupportTicket(sb, {
      userId: 'user-1',
      userEmail: 'owner@example.com',
      subject: 'Need help',
      description: 'Service will not boot after reboot',
      priority: 'high',
    })

    expect(result.failed).toBe(false)
    expect(result.ticket?.subject).toBe('Need help')
    expect(attempts.length).toBeGreaterThan(1)
    expect(attempts.at(-1)?.subject).toBe('Need help')
  })

  it('strips staff-only ticket fields from the customer payload', () => {
    const ticket = toCustomerTicket({
      id: '11111111-1111-4111-8111-111111111111',
      subject: 'Need help',
      description: 'VPN drops',
      status: 'open',
      priority: 'high',
      internal_notes: 'staff only',
      staff_notes: 'also staff',
      assigned_to: 'ops@example.com',
    })
    expect(ticket.subject).toBe('Need help')
    expect((ticket as { internal_notes?: string }).internal_notes).toBeUndefined()
    expect((ticket as { staff_notes?: string }).staff_notes).toBeUndefined()
    expect(ticket.assigned_to).toBeUndefined()
  })
})
