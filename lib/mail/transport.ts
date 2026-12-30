import nodemailer from 'nodemailer'
import { CONTACT } from '@/lib/contact'

export type OutboundMail = {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
  headers?: Record<string, string>
}

export type TransportResult = {
  ok: boolean
  provider: 'smtp' | 'resend' | 'postal' | 'none'
  error?: string
  messageId?: string
}

export type MailProviderChoice = 'smtp' | 'resend' | 'postal' | 'auto'

export type MailTransportInspection = {
  choice: MailProviderChoice
  smtpConfigured: boolean
  resendConfigured: boolean
  ready: boolean
  detail: string
}

export function mailProviderChoice(raw?: string | null): MailProviderChoice {
  const value = String(raw ?? process.env.MAIL_PROVIDER ?? 'auto').trim().toLowerCase()
  if (value === 'smtp' || value === 'resend' || value === 'postal') return value
  return 'auto'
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

async function smtpSettings() {
  const { loadPlatformControls } = await import('@/lib/platform/controls');
  const controls = await loadPlatformControls();
  return {
    host: controls.smtp_host.trim() || process.env.SMTP_HOST?.trim() || '',
    port: controls.smtp_port || Number(process.env.SMTP_PORT || 587),
    user: controls.smtp_user.trim() || process.env.SMTP_USER?.trim() || '',
    pass: controls.smtp_pass || process.env.SMTP_PASS || '',
    from: controls.smtp_from.trim() || fromAddress(),
    name: controls.smtp_sender_name.trim() || fromName(),
  };
}

async function sendViaSmtp(mail: OutboundMail): Promise<TransportResult> {
  const settings = await smtpSettings();
  const host = settings.host;
  if (!host) return { ok: false, provider: 'none', error: 'SMTP_HOST is empty' }

  const port = settings.port;
  const user = settings.user;
  const pass = settings.pass;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass } : undefined,
  })

  const info = await transporter.sendMail({
    from: `"${settings.name}" <${settings.from}>`,
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    replyTo: mail.replyTo || CONTACT.email.support,
    headers: mail.headers,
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
      headers: mail.headers,
    }),
  })

  if (!res.ok) {
    return { ok: false, provider: 'resend', error: `Resend ${res.status}: ${(await res.text()).slice(0, 300)}` }
  }
  const body = (await res.json().catch(() => ({}))) as { id?: string }
  return { ok: true, provider: 'resend', messageId: body.id }
}

async function selectedMailProvider(): Promise<MailProviderChoice> {
  try {
    const { loadPlatformControls } = await import('@/lib/platform/controls');
    const controls = await loadPlatformControls();
    const stored = String((controls as { mail_provider?: string }).mail_provider || '').trim();
    if (stored) return mailProviderChoice(stored);
  } catch {
    // Env MAIL_PROVIDER remains the selector when platform controls cannot be read.
  }
  return mailProviderChoice();
}

/**
 * MAIL_PROVIDER=smtp|resend uses that transport only.
 * MAIL_PROVIDER=auto (default) prefers SMTP, then Resend.
 */
export async function deliverMail(mail: OutboundMail): Promise<TransportResult> {
  const choice = await selectedMailProvider();
  const settings = await smtpSettings();
  const resendReady = Boolean(process.env.RESEND_API_KEY?.trim());

  if (choice === 'smtp') {
    if (!settings.host) {
      return { ok: false, provider: 'none', error: 'MAIL_PROVIDER=smtp, but SMTP is not configured' };
    }
    try {
      return await sendViaSmtp(mail);
    } catch (err) {
      return { ok: false, provider: 'smtp', error: err instanceof Error ? err.message : String(err) };
    }
  }

  if (choice === 'resend') {
    if (!resendReady) {
      return { ok: false, provider: 'none', error: 'MAIL_PROVIDER=resend, but RESEND_API_KEY is empty' };
    }
    return sendViaResend(mail);
  }

  if (choice === 'postal') {
    const { sendViaPostal, postalConfigured } = await import('@/lib/mail/postal');
    if (!postalConfigured()) {
      return { ok: false, provider: 'none', error: 'MAIL_PROVIDER=postal, but Postal is not configured' };
    }
    return sendViaPostal(mail);
  }

  if (settings.host) {
    try {
      return await sendViaSmtp(mail)
    } catch (err) {
      const smtpError = err instanceof Error ? err.message : String(err)
      if (resendReady) {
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

  const { sendViaPostal, postalConfigured } = await import('@/lib/mail/postal');
  if (postalConfigured()) {
    return sendViaPostal(mail);
  }

  if (resendReady) {
    return sendViaResend(mail)
  }

  return {
    ok: false,
    provider: 'none',
    error: 'No mail transport configured (set SMTP_HOST, POSTAL_URL, or RESEND_API_KEY on the app service)',
  }
}

export function mailTransportConfigured(): boolean {
  const choice = mailProviderChoice();
  const smtp = Boolean(process.env.SMTP_HOST?.trim());
  const resend = Boolean(process.env.RESEND_API_KEY?.trim());
  const postal = Boolean(process.env.POSTAL_URL?.trim() && process.env.POSTAL_API_KEY?.trim());
  if (choice === 'smtp') return smtp;
  if (choice === 'resend') return resend;
  if (choice === 'postal') return postal;
  return smtp || postal || resend;
}

export async function inspectMailTransports(): Promise<MailTransportInspection> {
  const choice = await selectedMailProvider();
  let smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());
  try {
    const settings = await smtpSettings();
    smtpConfigured = smtpConfigured || Boolean(settings.host);
  } catch {
    // Keep the env SMTP flag when platform controls cannot be read.
  }
  const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const postalConfigured = Boolean(process.env.POSTAL_URL?.trim() && process.env.POSTAL_API_KEY?.trim());
  const ready =
    choice === 'smtp'
      ? smtpConfigured
      : choice === 'resend'
        ? resendConfigured
        : choice === 'postal'
          ? postalConfigured
          : smtpConfigured || postalConfigured || resendConfigured;
  const parts = [
    `provider ${choice}`,
    smtpConfigured ? 'SMTP configured' : 'SMTP unset',
    postalConfigured ? 'Postal configured' : 'Postal unset',
    resendConfigured ? 'Resend configured' : 'Resend unset',
  ];
  return {
    choice,
    smtpConfigured,
    resendConfigured,
    ready,
    detail: parts.join(' · '),
  };
}

/** True when the selected mail provider can send. */
export async function resolveMailTransportReady(): Promise<boolean> {
  const inspection = await inspectMailTransports();
  return inspection.ready;
}
