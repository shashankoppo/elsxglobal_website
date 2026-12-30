/**
 * Signed one-click unsubscribe for offer mail.
 * Token is HMAC(email) so the link cannot be forged for another recipient.
 */

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CONTACT } from '@/lib/contact';

function secret(): string {
  return process.env.JWT_SECRET || process.env.ADMIN_SECRET || '';
}

export function unsubscribeToken(email: string): string | null {
  const key = secret();
  const recipient = email.trim().toLowerCase();
  if (!key || !recipient.includes('@')) return null;
  const mac = crypto.createHmac('sha256', key).update(`offer-unsub:${recipient}`).digest('hex');
  return Buffer.from(`${recipient}:${mac}`).toString('base64url');
}

export function verifyUnsubscribeToken(token: string): string | null {
  const key = secret();
  if (!key || !token) return null;
  let decoded = '';
  try {
    decoded = Buffer.from(token, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const cut = decoded.lastIndexOf(':');
  if (cut <= 0) return null;
  const email = decoded.slice(0, cut).trim().toLowerCase();
  const mac = decoded.slice(cut + 1);
  const expected = crypto.createHmac('sha256', key).update(`offer-unsub:${email}`).digest('hex');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return email.includes('@') ? email : null;
}

export function offerUnsubscribeUrl(email: string): string | null {
  const token = unsubscribeToken(email);
  if (!token) return null;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || CONTACT.website.main).replace(/\/+$/, '');
  return `${site}/api/mail/unsubscribe/?token=${encodeURIComponent(token)}`;
}

export async function persistOfferUnsubscribe(
  admin: SupabaseClient,
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const recipient = email.trim().toLowerCase();
  const existing = await admin.from('mail_suppressions').select('email, reason').eq('email', recipient).maybeSingle();
  if (existing.error && existing.error.code !== 'PGRST116') {
    return { ok: false, error: 'lookup failed' };
  }
  const currentReason = String(existing.data?.reason || '');
  if (existing.data?.email && currentReason && currentReason !== 'offer_unsubscribe') {
    return { ok: true };
  }
  const { error } = await admin.from('mail_suppressions').upsert(
    { email: recipient, reason: 'offer_unsubscribe' },
    { onConflict: 'email' }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
