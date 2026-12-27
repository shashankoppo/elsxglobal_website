/**
 * Reseller customer invite mail — first-party accept path on the portal.
 */

import { CONTACT } from '@/lib/contact';
import { emitMailEvent } from '@/lib/mail/send';

export function resellerInvitePath(token: string): string {
  return `/portal/reseller-invite/?token=${encodeURIComponent(token)}`;
}

export function resellerInviteHref(token: string): string {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || CONTACT.website.main).replace(/\/+$/, '');
  return `${site}${resellerInvitePath(token)}`;
}

export async function emitResellerInviteMail(opts: {
  to: string;
  token: string;
  companyName: string;
  expiresAt: string;
}): Promise<{ mailed: boolean }> {
  const href = resellerInviteHref(opts.token);
  const company = opts.companyName.trim() || 'A VaultHost reseller';
  try {
    const result = await emitMailEvent('reseller_invite', {
      to: opts.to,
      subject: `${company} invited you to VaultHost`,
      company,
      href,
      message: `${company} invited ${opts.to} to their VaultHost customer list. Sign in with this email and accept the invite. Checkout and invoices stay on VaultHost. This invite expires ${opts.expiresAt}.`,
    });
    return { mailed: Boolean(result.sent || result.outboxId) };
  } catch {
    return { mailed: false };
  }
}
