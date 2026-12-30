import { one } from './db';
import type { ZtSettings } from './store';

export function escapeHtml(v: string) {
  return v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export async function sendMail(to: string, subject: string, lines: string[]): Promise<boolean> {
  try {
    const { deliverImmediateMail } = await import('@/lib/mail/immediate');
    const sent = await deliverImmediateMail({
      to,
      subject: subject.replace(/[\r\n]/g, ' ').slice(0, 200),
      text: lines.join('\n\n'),
      html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join(''),
    }, { template: 'zt_notice', body: lines.join('\n\n').slice(0, 2000) });
    return Boolean(sent.ok);
  } catch {
    return false;
  }
}

export async function notifyOwner(owner: string, settings: ZtSettings, subject: string, lines: string[]): Promise<void> {
  let to = settings.config.notifyEmail;
  if (!to) {
    const row = await one<{ email: string | null }>('SELECT email FROM auth.users WHERE id = $1', [owner]).catch(() => null);
    to = row?.email || '';
  }
  if (to) await sendMail(to, subject, lines);
}
