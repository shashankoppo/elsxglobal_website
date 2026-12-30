/** Optional Postal HTTP API. SMTP via Nodemailer remains the default OSS transport. */

import { CONTACT } from '@/lib/contact';
import { envUrl } from '@/lib/oss/probe';
import type { OutboundMail, TransportResult } from '@/lib/mail/transport';

export function postalConfigured(): boolean {
  return Boolean(envUrl('POSTAL_URL') && String(process.env.POSTAL_API_KEY || '').trim());
}

export async function sendViaPostal(mail: OutboundMail): Promise<TransportResult> {
  const base = envUrl('POSTAL_URL');
  const key = String(process.env.POSTAL_API_KEY || '').trim();
  if (!base || !key) return { ok: false, provider: 'none', error: 'Postal is not configured' };

  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_ADMIN_EMAIL?.trim() ||
    CONTACT.email.support;

  const res = await fetch(`${base}/api/v1/send/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Server-API-Key': key,
    },
    body: JSON.stringify({
      to: [mail.to],
      from,
      subject: mail.subject,
      html_body: mail.html,
      plain_body: mail.text,
      reply_to: mail.replyTo || CONTACT.email.support,
      headers: mail.headers,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    return { ok: false, provider: 'none', error: `Postal ${res.status}` };
  }
  const body = (await res.json().catch(() => ({}))) as { data?: { message_id?: string } };
  return { ok: true, provider: 'smtp', messageId: body.data?.message_id };
}
