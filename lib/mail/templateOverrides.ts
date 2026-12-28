/**
 * Admin-editable mail copy. Catalog renderers stay as the fallback body.
 * Placeholders: {{orderId}} {{invoiceId}} {{serviceId}} {{ticketId}} {{planName}}
 * {{subject}} {{name}} {{email}} {{message}} {{href}} {{quoteNumber}} {{totalInr}}
 */

import type { MailEventId, MailEventPayload } from '@/lib/mail/events';
import { CONTACT } from '@/lib/contact';

export type MailTemplateOverride = {
  event_id: string;
  subject: string;
  body_html: string;
  body_text: string;
};

export type RenderedMail = { subject: string; html: string; text: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || CONTACT.website.main;
}

function layout(title: string, bodyHtml: string): string {
  const brand = CONTACT.company.brand;
  const support = CONTACT.email.support;
  const phone = CONTACT.phone.primary;
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#0b1220;color:#e8eefc;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1220;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#121a2b;border:1px solid #243047;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:24px 28px;border-bottom:1px solid #243047;">
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">${escapeHtml(brand)}</div>
        </td></tr>
        <tr><td style="padding:28px;">${bodyHtml}</td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid #243047;font-size:12px;color:#9fb0cc;line-height:1.5;">
          Support: <a href="mailto:${escapeHtml(support)}" style="color:#7db4ff;">${escapeHtml(support)}</a>
          · ${escapeHtml(phone)}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function mailPlaceholderMap(
  payload: MailEventPayload & { quoteNumber?: string; totalInr?: string }
): Record<string, string> {
  return {
    orderId: payload.orderId || '',
    invoiceId: payload.invoiceId || '',
    serviceId: payload.serviceId || '',
    ticketId: payload.ticketId || '',
    planName: payload.planName || '',
    subject: payload.subject || '',
    name: payload.name || '',
    email: payload.email || payload.to || '',
    message: payload.message || '',
    href: payload.href || `${siteUrl()}/portal`,
    daysLeft: payload.daysLeft != null ? String(payload.daysLeft) : '',
    hostname: payload.hostname || '',
    quoteNumber: payload.quoteNumber || '',
    totalInr: payload.totalInr || '',
    brand: CONTACT.company.brand,
    supportEmail: CONTACT.email.support,
  };
}

export function interpolateMail(template: string, vars: Record<string, string>, html: boolean): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_all, key: string) => {
    const value = vars[key] ?? '';
    return html ? escapeHtml(value) : value;
  });
}

export function applyMailTemplateOverride(
  override: MailTemplateOverride | null | undefined,
  fallback: RenderedMail,
  payload: MailEventPayload & { quoteNumber?: string; totalInr?: string }
): RenderedMail {
  if (!override) return fallback;
  const vars = mailPlaceholderMap(payload);
  const subject = interpolateMail(override.subject || fallback.subject, vars, false).trim() || fallback.subject;
  const text = interpolateMail(override.body_text || fallback.text, vars, false).trim() || fallback.text;
  const rawHtml = interpolateMail(override.body_html || '', vars, true).trim();
  const html = rawHtml
    ? rawHtml.startsWith('<!DOCTYPE') || rawHtml.startsWith('<html')
      ? rawHtml
      : layout(subject, rawHtml)
    : fallback.html;
  return { subject, html, text };
}

export async function loadMailTemplateOverride(
  admin: { from: (table: string) => any } | null,
  event: MailEventId
): Promise<MailTemplateOverride | null> {
  if (!admin) return null;
  try {
    const { data } = await admin
      .from('mail_template_overrides')
      .select('event_id, subject, body_html, body_text')
      .eq('event_id', event)
      .maybeSingle();
    if (!data) return null;
    return data as MailTemplateOverride;
  } catch {
    return null;
  }
}

export async function renderMailWithOverrides(
  event: MailEventId,
  payload: MailEventPayload & { quoteNumber?: string; totalInr?: string },
  admin?: { from: (table: string) => any } | null
): Promise<RenderedMail> {
  const { renderMail } = await import('@/lib/mail/templates');
  const fallback = renderMail(event, payload);
  const override = await loadMailTemplateOverride(admin || null, event);
  return applyMailTemplateOverride(override, fallback, payload);
}
