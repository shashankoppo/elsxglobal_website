import nodemailer from 'nodemailer'
import { CONTACT } from '@/lib/contact'

export type OutboundMail = {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

export type TransportResult = {
  ok: boolean
  provider: 'smtp' | 'resend' | 'none'
  error?: string
  messageId?: string
}

function fromAddress(): string {
  return (
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_ADMIN_EMAIL?.trim() ||
    CONTACT.email.support
  )
}

function fromName(): string {
  return process.env.SMTP_SENDER_NAME?.trim() || CONTACT.company.brand
}

async function sendViaSmtp(mail: OutboundMail): Promise<TransportResult> {
  const host = process.env.SMTP_HOST?.trim()
  if (!host) return { ok: false, provider: 'none', error: 'SMTP_HOST is empty' }

  const port = Number(process.env.SMTP_PORT || 587)
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS || ''
  const secure = process.env.SMTP_SECURE === 'true' || port === 465

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass } : undefined,
  })

  const info = await transporter.sendMail({
    from: `"${fromName()}" <${fromAddress()}>`,
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    replyTo: mail.replyTo || CONTACT.email.support,
  })

  return {
    ok: true,
    provider: 'smtp',
    messageId: typeof info.messageId === 'string' ? info.messageId : undefined,
  }
}

async function sendViaResend(mail: OutboundMail): Promise<TransportResult> {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) return { ok: false, provider: 'none', error: 'RESEND_API_KEY is empty' }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${fromName()} <${fromAddress()}>`,
      to: [mail.to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      reply_to: mail.replyTo || CONTACT.email.support,
    }),
  })

  if (!res.ok) {
    return { ok: false, provider: 'resend', error: `Resend ${res.status}: ${(await res.text()).slice(0, 300)}` }
  }
  const body = (await res.json().catch(() => ({}))) as { id?: string }
  return { ok: true, provider: 'resend', messageId: body.id }
}

/**
 * Prefer the same SMTP GoTrue uses. Fall back to Resend when SMTP is unset.
 */
export async function deliverMail(mail: OutboundMail): Promise<TransportResult> {
  if (process.env.SMTP_HOST?.trim()) {
    try {
      return await sendViaSmtp(mail)
    } catch (err) {
      const smtpError = err instanceof Error ? err.message : String(err)
      if (process.env.RESEND_API_KEY?.trim()) {
        const fallback = await sendViaResend(mail)
        if (fallback.ok) return fallback
        return {
          ok: false,
          provider: 'smtp',
          error: `SMTP failed (${smtpError}); Resend failed (${fallback.error || 'unknown'})`,
        }
      }
      return { ok: false, provider: 'smtp', error: smtpError }
    }
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend(mail)
  }

  return {
    ok: false,
    provider: 'none',
    error: 'No mail transport configured (set SMTP_HOST or RESEND_API_KEY on the app service)',
  }
}

export function mailTransportConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() || process.env.RESEND_API_KEY?.trim())
}
