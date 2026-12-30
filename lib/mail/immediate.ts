/**
 * Immediate send for time-boxed codes. Codes are never written to mail_outbox.
 */

import { deliverMail, type OutboundMail, type TransportResult } from '@/lib/mail/transport';
import { isRecipientSuppressed } from '@/lib/mail/outbox';
import { mailAdminClient } from '@/lib/mail/client';

export async function deliverImmediateMail(
  mail: OutboundMail,
  log?: { template: string; body: string }
): Promise<TransportResult> {
  const admin = mailAdminClient();
  if (admin && (await isRecipientSuppressed(admin, mail.to, log?.template))) {
    return { ok: false, provider: 'none', error: 'Recipient suppressed' };
  }
  const result = await deliverMail(mail);
  if (admin && log) {
    const loggedSubject = log.template === 'zt_otp' ? 'Zero Trust sign-in code' : mail.subject;
    await admin.from('email_log').insert({
      recipient: mail.to.trim().toLowerCase(),
      subject: loggedSubject,
      body: log.body,
      template: log.template,
      status: result.ok ? 'sent' : 'failed',
      error: result.error || null,
    });
  }
  return result;
}
