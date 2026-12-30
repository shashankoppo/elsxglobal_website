import crypto from 'crypto'
import { CONTACT } from '@/lib/contact'
import { MAIL_EVENTS, type MailEventId, type MailEventPayload } from '@/lib/mail/events'
import { renderMail } from '@/lib/mail/templates'
import { deliverMail, resolveMailTransportReady } from '@/lib/mail/transport'
import { attemptOutboxSend, enqueueMail, type OutboxRow } from '@/lib/mail/outbox'
import { mailAdminClient } from '@/lib/mail/client'
import { offerUnsubscribeUrl } from '@/lib/mail/unsubscribe'

function adminClient() {
  return mailAdminClient()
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
  if (!supabase) return
  const related =
    row.related_id && /^[0-9a-f-]{36}$/i.test(row.related_id) ? row.related_id : null
  const { error } = await supabase.from('email_log').insert({ ...row, related_id: related })
  if (error) console.error('[mail] email_log insert failed:', error.message)
}

function relatedType(event: MailEventId): string {
  if (event.startsWith('ticket_')) return 'ticket'
  if (event === 'contact_lead') return 'lead'
  if (event === 'credentials_delivered' || event === 'renewal_reminder' || event === 'service_suspended' || event === 'service_restored' || event === 'domain_registered') return 'service'
  if (event === 'onion_request_update') return 'onion'
  if (event === 'invoice_issued') return 'invoice'
  if (event === 'offer_notice') return 'offer'
  if (event === 'deal_room_invite' || event === 'org_invite' || event === 'reseller_invite') return 'invite'
  if (event === 'staff_notice') return 'staff'
  if (event === 'quote_sent') return 'quote'
  if (event === 'account_onboarded') return 'user'
  return 'order'
}

function relatedId(event: MailEventId, payload: MailEventPayload): string | null {
  if (event.startsWith('ticket_')) return payload.ticketId || null
  if (event === 'credentials_delivered' || event === 'renewal_reminder' || event === 'onion_request_update' || event === 'service_suspended' || event === 'service_restored' || event === 'domain_registered') {
    return payload.serviceId || null
  }
  if (event === 'invoice_issued' || event === 'wallet_topup') return payload.invoiceId || payload.orderId || null
  if (event === 'contact_lead' || event === 'offer_notice') return payload.email || payload.href || null
  return payload.orderId || payload.href || null
}

export function mailIdempotencyKey(event: MailEventId, payload: MailEventPayload, to: string): string {
  const rel = relatedId(event, payload) || payload.subject || payload.planName || ''
  const hour = new Date().toISOString().slice(0, 13)
  if (!relatedId(event, payload) || event === 'contact_lead' || event === 'offer_notice' || event === 'staff_notice') {
    const digest = crypto
      .createHash('sha256')
      .update(`${payload.email || ''}|${payload.subject || ''}|${payload.message || ''}|${payload.href || ''}`)
      .digest('hex')
      .slice(0, 16)
    const minute = new Date().toISOString().slice(0, 16)
    return `${event}:${to}:${digest}:${minute}`.slice(0, 240)
  }
  if (event === 'onion_request_update') {
    const stamp = payload.hostname || payload.subject || 'update'
    return `${event}:${to}:${rel}:${stamp}:${hour}`.slice(0, 240)
  }
  if (event === 'ticket_replied' || event === 'ticket_customer_replied') {
    const stamp = crypto.createHash('sha256').update(String(payload.replyPreview || payload.message || '')).digest('hex').slice(0, 12)
    const minute = new Date().toISOString().slice(0, 16)
    return `${event}:${to}:${rel}:${stamp}:${minute}`.slice(0, 240)
  }
  return `${event}:${to}:${rel}:${hour}`.slice(0, 240)
}

function redactInviteLog(event: MailEventId, body: string): string {
  if (event !== 'deal_room_invite' && event !== 'reseller_invite') return body
  return body
    .replace(/invite token [A-Za-z0-9._-]+/gi, 'invite token [redacted]')
    .replace(/invite=[^&\s]+/gi, 'invite=[redacted]')
    .replace(/token=[^&\s]+/gi, 'token=[redacted]')
}

export type EmitMailResult = {
  sent: boolean
  skipped?: boolean
  provider?: string
  error?: string
  outboxId?: string | null
}

/**
 * Queue a catalogued transactional email, then attempt delivery.
 * Failures stay on the outbox for retry. Never throws to callers.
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

    const { renderMailWithOverrides } = await import('@/lib/mail/templateOverrides')
    let rendered = await renderMailWithOverrides(event, payload, adminClient())
    if (event === 'offer_notice') {
      const unsub = offerUnsubscribeUrl(to)
      if (unsub) {
        rendered = {
          ...rendered,
          text: `${rendered.text}\n\nStop offer mail: ${unsub}`,
          html: `${rendered.html}<p style="margin-top:16px;font-size:12px;color:#9fb0cc;"><a href="${unsub}" style="color:#7db4ff;">Unsubscribe from offer mail</a></p>`,
        }
      }
    }
    const replyTo = event === 'contact_lead' ? payload.email || CONTACT.email.general : CONTACT.email.support
    const queued = await enqueueMail({
      idempotencyKey: mailIdempotencyKey(event, payload, to),
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      template: event,
      relatedId: relatedId(event, payload),
      relatedType: relatedType(event),
      replyTo,
    })

    if (queued.status === 'suppressed') {
      await logEmail({
        recipient: to,
        subject: rendered.subject,
        body: redactInviteLog(event, rendered.text),
        template: event,
        related_id: relatedId(event, payload),
        related_type: relatedType(event),
        status: 'suppressed',
        error: 'Recipient is on the suppression list',
      })
      return { sent: false, skipped: true, error: 'Recipient suppressed', outboxId: queued.id }
    }

    const admin = adminClient()
    if (queued.id && admin) {
      const { data } = await admin.from('mail_outbox').select('*').eq('id', queued.id).maybeSingle()
      if (data) {
        if (data.status === 'sent') {
          return { sent: true, outboxId: queued.id }
        }
        const result = await attemptOutboxSend(admin, data as OutboxRow)
        return {
          sent: result.sent,
          skipped: !result.sent,
          error: result.error,
          outboxId: queued.id,
        }
      }
    }

    // Outbox table not migrated yet — fall back to direct send + email_log.
    if (!(await resolveMailTransportReady())) {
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
      body: redactInviteLog(event, rendered.text),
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

export async function emitStaffNotice(input: {
  to: string
  subject: string
  message: string
}): Promise<EmitMailResult> {
  const to = String(input.to || '').trim().toLowerCase()
  const subject = String(input.subject || '').trim().slice(0, 180)
  const message = String(input.message || '').trim().slice(0, 8000)
  if (!to.includes('@')) return { sent: false, error: 'Recipient missing' }
  if (subject.length < 3) return { sent: false, error: 'Subject is required' }
  if (message.length < 2) return { sent: false, error: 'Message is required' }

  const { renderMailWithOverrides } = await import('@/lib/mail/templateOverrides')
  const rendered = await renderMailWithOverrides('staff_notice', { to, subject, message }, adminClient())
  const queued = await enqueueMail({
    idempotencyKey: `staff_notice:${to}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`.slice(0, 240),
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    template: 'staff_notice',
    relatedType: 'staff',
    replyTo: CONTACT.email.support,
  })

  if (queued.status === 'suppressed') {
    await logEmail({
      recipient: to,
      subject: rendered.subject,
      body: rendered.text,
      template: 'staff_notice',
      related_type: 'staff',
      status: 'suppressed',
      error: 'Recipient is on the suppression list',
    })
    return { sent: false, skipped: true, error: 'Recipient suppressed', outboxId: queued.id }
  }

  const admin = adminClient()
  if (queued.id && admin) {
    const { data } = await admin.from('mail_outbox').select('*').eq('id', queued.id).maybeSingle()
    if (data) {
      const result = await attemptOutboxSend(admin, data as OutboxRow)
      await logEmail({
        recipient: to,
        subject: rendered.subject,
        body: rendered.text,
        template: 'staff_notice',
        related_type: 'staff',
        status: result.sent ? 'sent' : result.status === 'skipped' ? 'skipped' : 'failed',
        error: result.error || null,
      })
      return {
        sent: result.sent,
        skipped: result.status === 'skipped',
        error: result.error,
        outboxId: queued.id,
      }
    }
  }

  if (!(await resolveMailTransportReady())) {
    await logEmail({
      recipient: to,
      subject: `[not-sent] staff_notice`,
      body: rendered.text,
      template: 'staff_notice',
      related_type: 'staff',
      status: 'skipped',
      error: 'No SMTP_HOST or RESEND_API_KEY on app',
    })
    return { sent: false, skipped: true, error: 'Mail transport not configured' }
  }

  const result = await deliverMail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: CONTACT.email.support,
  })
  await logEmail({
    recipient: to,
    subject: rendered.subject,
    body: rendered.text,
    template: 'staff_notice',
    related_type: 'staff',
    status: result.ok ? 'sent' : 'failed',
    error: result.error || null,
  })
  return { sent: result.ok, provider: result.provider, error: result.error }
}

export function staffOpsInbox(): string {
  return process.env.OPS_ALERT_EMAIL?.trim() || CONTACT.email.support
}
