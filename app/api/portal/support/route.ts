import { requireAuth } from '@/lib/supabase/auth-helpers'
import { emitMailEvent } from '@/lib/mail'
import { ok, err } from '@/lib/core/api-response'

export const dynamic = 'force-dynamic'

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

    let { data, error } = await auth.supabase
      .from('support_tickets')
      .insert({
        user_id: auth.userId,
        user_email: auth.user.email || null,
        title,
        message,
        priority,
        status: 'open',
      })
      .select('id,title,subject,status,created_at')
      .single()

    if (error) {
      const retry = await auth.supabase
        .from('support_tickets')
        .insert({
          user_id: auth.userId,
          user_email: auth.user.email || null,
          subject: title,
          description: message,
          priority,
          status: 'open',
        })
        .select('id,title,subject,status,created_at')
        .single()
      data = retry.data
      error = retry.error
    }

    if (error || !data) {
      return err('TICKET_CREATE_FAILED', 'Failed to create ticket', { status: 500 })
    }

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
      href: '/portal/support',
      relatedType: 'ticket',
      relatedId: String(data.id),
    })

    return ok({ ticket: data })
  } catch (e) {
    console.error('[support]', e instanceof Error ? e.message : e)
    return err('TICKET_CREATE_FAILED', 'Failed to create ticket', { status: 500 })
  }
}
