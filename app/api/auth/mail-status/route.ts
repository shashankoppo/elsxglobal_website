import { ok } from '@/lib/core/api-response'
import { mailTransportConfigured } from '@/lib/mail'

/**
 * Public readiness signal for email OTP + transactional mail UI.
 * Never exposes credentials.
 */
export async function GET() {
  const smtpHost = Boolean(process.env.SMTP_HOST?.trim())
  const resend = Boolean(process.env.RESEND_API_KEY?.trim())
  const appMail = mailTransportConfigured()
  return ok({
    configured: smtpHost || resend,
    authSmtp: smtpHost,
    appMail,
    guacamole: Boolean(
      process.env.GUACAMOLE_PUBLIC_URL?.trim() || process.env.NEXT_PUBLIC_GUACAMOLE_URL?.trim()
    ),
    message: appMail
      ? 'App can send transactional mail (SMTP and/or Resend).'
      : 'Set SMTP_* (preferred) or RESEND_API_KEY on the app service for order/support emails.',
  })
}
