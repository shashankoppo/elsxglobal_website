import { createClient } from '@supabase/supabase-js'
import { CONTACT } from '@/lib/contact'
import { MAIL_EVENTS, type MailEventId, type MailEventPayload } from '@/lib/mail/events'
import { renderMail } from '@/lib/mail/templates'
import { deliverMail, mailTransportConfigured } from '@/lib/mail/transport'

function adminClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || key.includes('placeholder')) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function logEmail(row: {
  recipient: string
  subject: string
  body: string
  template: string
  related_id?: string | null
  related_type?: string | null
  status: string
  error?: string | null
}) {
  const supabase = adminClient()
  if (supabase) {
    const { error } = await supabase.from('email_log').insert(row)
    if (!error) return
    console.error('[mail] email_log insert failed:', error.message)
  }
  // PG fallback during PostgREST boot / JWT mismatch (same table fulfillOrder uses)
  try {
    const { pgInsertRow } = await import('@/lib/db/pgFallback')
    await pgInsertRow('email_log', row)
  } catch (e) {
    console.error('[mail] email_log pg fallback failed:', e instanceof Error ? e.message : e)
  }
}

function relatedType(event: MailEventId): string {
  if (event.startsWith('ticket_')) return 'ticket'
  if (event === 'contact_lead') return 'lead'
  if (event === 'credentials_delivered' || event === 'renewal_reminder') return 'service'
  if (event === 'invoice_issued') return 'invoice'
  if (event === 'offer_notice') return 'offer'
  return 'order'
}

function relatedId(event: MailEventId, payload: MailEventPayload): string | null {
  if (event.startsWith('ticket_')) return payload.ticketId || null
  if (event === 'credentials_delivered' || event === 'renewal_reminder') {
    return payload.serviceId || null
  }
  if (event === 'invoice_issued') return payload.invoiceId || payload.orderId || null
  if (event === 'contact_lead' || event === 'offer_notice') return null
  return payload.orderId || null
}

export type EmitMailResult = {
  sent: boolean
  skipped?: boolean
  provider?: string
  error?: string
}

/**
 * Fire a catalogued transactional email. Never throws to callers — fulfillment must stay resilient.
 */
export async function emitMailEvent(
  event: MailEventId,
  payload: MailEventPayload
): Promise<EmitMailResult> {
  try {
    const meta = MAIL_EVENTS[event]
    if (!meta) return { sent: false, error: 'Unknown mail event' }

    const to = String(payload.to || '').trim().toLowerCase()
    if (!to.includes('@')) {
      return { sent: false, error: 'Recipient missing' }
    }

    if (!mailTransportConfigured()) {
      await logEmail({
        recipient: to,
        subject: `[not-sent] ${event}`,
        body: JSON.stringify(payload),
        template: event,
        related_id: relatedId(event, payload),
        related_type: relatedType(event),
        status: 'skipped',
        error: 'No SMTP_HOST or RESEND_API_KEY on app',
      })
      return { sent: false, skipped: true, error: 'Mail transport not configured' }
    }

    const rendered = renderMail(event, payload)
    const result = await deliverMail({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: event === 'contact_lead' ? payload.email || CONTACT.email.general : CONTACT.email.support,
    })

    await logEmail({
      recipient: to,
      subject: rendered.subject,
      body: rendered.text,
      template: event,
      related_id: relatedId(event, payload),
      related_type: relatedType(event),
      status: result.ok ? 'sent' : 'failed',
      error: result.error || null,
    })

    return {
      sent: result.ok,
      provider: result.provider,
      error: result.error,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[mail] emit ${event} failed:`, message)
    return { sent: false, error: message }
  }
}

export function staffOpsInbox(): string {
  return process.env.OPS_ALERT_EMAIL?.trim() || CONTACT.email.support
}
