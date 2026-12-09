import { ok } from '@/lib/core/api-response'

/**
 * Public readiness signal for email OTP UI.
 * Only exposes whether a mail host is configured — never credentials.
 */
export async function GET() {
  const configured = Boolean(process.env.SMTP_HOST?.trim())
  return ok({
    configured,
    message: configured
      ? 'Auth can send email codes when the SMTP host accepts the message.'
      : 'SMTP_HOST is empty. Signup stays auto-confirmed and no email code is delivered.',
  })
}
