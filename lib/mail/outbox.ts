/**
 * Durable mail outbox: enqueue, send, retry with backoff, dead-letter.
 * Transactional callers stay non-throwing; the outbox is the source of truth.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { mailAdminClient } from '@/lib/mail/client';
import { deliverMail, resolveMailTransportReady } from '@/lib/mail/transport';
import { offerUnsubscribeUrl } from '@/lib/mail/unsubscribe';

const MAX_ATTEMPTS = 8;
const BACKOFF_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  4 * 60 * 60_000,
  12 * 60 * 60_000,
  24 * 60 * 60_000,
];

export type OutboxStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'dead' | 'skipped' | 'suppressed';

export type OutboxRow = {
  id: string;
  idempotency_key: string;
  recipient: string;
  subject: string;
  html: string | null;
  text_body: string | null;
  template: string | null;
  related_id: string | null;
  related_type: string | null;
  reply_to?: string | null;
  status: OutboxStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at: string | null;
  last_error: string | null;
  provider: string | null;
  provider_message_id: string | null;
};

function adminClient(): SupabaseClient | null {
  return mailAdminClient();
}

export function backoffMs(attempts: number): number {
  const idx = Math.max(0, Math.min(BACKOFF_MS.length - 1, attempts - 1));
  return BACKOFF_MS[idx];
}

export function nextAttemptIso(attempts: number, now = Date.now()): string {
  return new Date(now + backoffMs(attempts)).toISOString();
}

function isMissingRelation(err: { message?: string; code?: string } | null): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return code === '42P01' || code === 'PGRST205' || /does not exist|schema cache/i.test(msg);
}

function isMissingColumn(err: { message?: string; code?: string } | null): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return code === '42703' || /reply_to/i.test(msg);
}

/** Offer unsubscribe keeps billing and security mail. Staff/bounce reasons block every template. */
export function suppressionBlocksMail(reason: string | null | undefined, template?: string | null): boolean {
  const value = String(reason || 'manual').trim().toLowerCase();
  if (value === 'offer_unsubscribe') return template === 'offer_notice';
  return true;
}

export async function isRecipientSuppressed(
  admin: SupabaseClient,
  email: string,
  template?: string | null
): Promise<boolean> {
  const { data, error } = await admin
    .from('mail_suppressions')
    .select('email, reason')
    .eq('email', email.toLowerCase())
    .maybeSingle();
  if (error) {
    if (isMissingRelation(error)) return false;
    console.error('[mail-outbox] suppression lookup failed:', error.message);
    return true;
  }
  if (!data?.email) return false;
  return suppressionBlocksMail(data.reason, template);
}

export async function enqueueMail(input: {
  idempotencyKey: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
  relatedId?: string | null;
  relatedType?: string | null;
  replyTo?: string;
}): Promise<{ id: string | null; status: OutboxStatus; skipped?: string }> {
  const admin = adminClient();
  if (!admin) return { id: null, status: 'skipped', skipped: 'no admin client' };

  const recipient = input.to.trim().toLowerCase();
  if (await isRecipientSuppressed(admin, recipient, input.template)) {
    return { id: null, status: 'suppressed', skipped: 'recipient suppressed' };
  }

  const row: Record<string, unknown> = {
    idempotency_key: input.idempotencyKey,
    recipient,
    subject: input.subject,
    html: input.html,
    text_body: input.text,
    template: input.template,
    related_id: input.relatedId || null,
    related_type: input.relatedType || null,
    reply_to: input.replyTo || null,
    status: 'queued',
    attempts: 0,
    max_attempts: MAX_ATTEMPTS,
    next_attempt_at: new Date().toISOString(),
    last_error: null,
    updated_at: new Date().toISOString(),
  };

  const existing = await admin
    .from('mail_outbox')
    .select('id, status')
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle();
  if (existing.error && isMissingRelation(existing.error)) {
    return { id: null, status: 'queued', skipped: 'outbox table missing' };
  }
  if (existing.data?.id) {
    return {
      id: String(existing.data.id),
      status: (existing.data.status as OutboxStatus) || 'queued',
    };
  }

  let inserted = await admin.from('mail_outbox').insert(row).select('id, status').maybeSingle();
  if (inserted.error && isMissingColumn(inserted.error)) {
    delete row.reply_to;
    inserted = await admin.from('mail_outbox').insert(row).select('id, status').maybeSingle();
  }
  if (inserted.error && isMissingRelation(inserted.error)) {
    return { id: null, status: 'queued', skipped: 'outbox table missing' };
  }
  if (inserted.error) {
    const raced = await admin
      .from('mail_outbox')
      .select('id, status')
      .eq('idempotency_key', input.idempotencyKey)
      .maybeSingle();
    if (raced.data?.id) {
      return { id: String(raced.data.id), status: (raced.data.status as OutboxStatus) || 'queued' };
    }
    console.error('[mail-outbox] enqueue failed:', inserted.error.message);
    return { id: null, status: 'failed', skipped: inserted.error.message };
  }
  return { id: inserted.data?.id ? String(inserted.data.id) : null, status: (inserted.data?.status as OutboxStatus) || 'queued' };
}

async function markLog(
  admin: SupabaseClient,
  row: {
    recipient: string;
    subject: string;
    body: string;
    template: string;
    related_id?: string | null;
    related_type?: string | null;
    status: string;
    error?: string | null;
  }
) {
  const related = row.related_id && /^[0-9a-f-]{36}$/i.test(row.related_id) ? row.related_id : null;
  const { error } = await admin.from('email_log').insert({ ...row, related_id: related });
  if (error) console.error('[mail] email_log insert failed:', error.message);
}

function redactLogBody(template: string | null, body: string): string {
  if (template === 'deal_room_invite' || template === 'reseller_invite') {
    return body
      .replace(/invite token [A-Za-z0-9._-]+/gi, 'invite token [redacted]')
      .replace(/invite=[^&\s]+/gi, 'invite=[redacted]')
      .replace(/token=[^&\s]+/gi, 'token=[redacted]');
  }
  return body;
}

export async function attemptOutboxSend(
  admin: SupabaseClient,
  row: OutboxRow
): Promise<{ sent: boolean; status: OutboxStatus; error?: string }> {
  if (row.status === 'sent') return { sent: true, status: 'sent' };

  if (await isRecipientSuppressed(admin, row.recipient, row.template)) {
    await admin
      .from('mail_outbox')
      .update({ status: 'suppressed', last_error: 'recipient suppressed', updated_at: new Date().toISOString() })
      .eq('id', row.id);
    return { sent: false, status: 'suppressed', error: 'Recipient suppressed' };
  }

  const ready = await resolveMailTransportReady();
  if (!ready) {
    await admin
      .from('mail_outbox')
      .update({
        status: 'queued',
        last_error: 'No SMTP host or Resend key on the app',
        next_attempt_at: nextAttemptIso(1),
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);
    return { sent: false, status: 'queued', error: 'Mail transport not configured' };
  }

  const { data: claimed } = await admin
    .from('mail_outbox')
    .update({
      status: 'sending',
      attempts: row.attempts + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .in('status', ['queued', 'failed', 'skipped'])
    .select('id')
    .maybeSingle();
  if (!claimed?.id) {
    return { sent: false, status: row.status, error: 'Outbox row already claimed' };
  }

  const result = await deliverMail({
    to: row.recipient,
    subject: row.subject,
    html: row.html || row.text_body || '',
    text: row.text_body || '',
    replyTo: row.reply_to || undefined,
    headers:
      row.template === 'offer_notice' && offerUnsubscribeUrl(row.recipient)
        ? {
            'List-Unsubscribe': `<${offerUnsubscribeUrl(row.recipient)}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
  });

  const attempts = row.attempts + 1;
  if (result.ok) {
    await admin
      .from('mail_outbox')
      .update({
        status: 'sent',
        provider: result.provider,
        provider_message_id: result.messageId || null,
        last_error: null,
        sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);
    await markLog(admin, {
      recipient: row.recipient,
      subject: row.subject,
      body: redactLogBody(row.template, row.text_body || ''),
      template: row.template || 'unknown',
      related_id: row.related_id,
      related_type: row.related_type,
      status: 'sent',
    });
    return { sent: true, status: 'sent' };
  }

  const dead = attempts >= (row.max_attempts || MAX_ATTEMPTS);
  const status: OutboxStatus = dead ? 'dead' : 'failed';
  await admin
    .from('mail_outbox')
    .update({
      status,
      last_error: result.error || 'send failed',
      provider: result.provider,
      next_attempt_at: dead ? null : nextAttemptIso(attempts),
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id);
  await markLog(admin, {
    recipient: row.recipient,
    subject: row.subject,
    body: redactLogBody(row.template, row.text_body || ''),
    template: row.template || 'unknown',
    related_id: row.related_id,
    related_type: row.related_type,
    status: dead ? 'dead' : 'failed',
    error: result.error || 'send failed',
  });
  return { sent: false, status, error: result.error };
}

async function reclaimOutbox(admin: SupabaseClient): Promise<void> {
  const stale = new Date(Date.now() - 10 * 60_000).toISOString();
  await admin
    .from('mail_outbox')
    .update({ status: 'queued', next_attempt_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('status', 'sending')
    .lt('updated_at', stale);
  await admin
    .from('mail_outbox')
    .update({ status: 'queued', next_attempt_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('status', 'skipped');
}

export async function drainMailOutbox(limit = 40): Promise<{
  scanned: number;
  sent: number;
  failed: number;
  skipped: number;
}> {
  const admin = adminClient();
  if (!admin) return { scanned: 0, sent: 0, failed: 0, skipped: 0 };

  await reclaimOutbox(admin);

  const now = new Date().toISOString();
  const { data, error } = await admin
    .from('mail_outbox')
    .select('*')
    .in('status', ['queued', 'failed', 'skipped'])
    .lte('next_attempt_at', now)
    .order('next_attempt_at', { ascending: true })
    .limit(limit);

  if (error) {
    if (!isMissingRelation(error)) console.error('[mail-outbox] drain list failed:', error.message);
    return { scanned: 0, sent: 0, failed: 0, skipped: 0 };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const raw of data || []) {
    const result = await attemptOutboxSend(admin, raw as OutboxRow);
    if (result.sent) sent += 1;
    else if (result.status === 'queued' || result.status === 'skipped' || result.status === 'suppressed') skipped += 1;
    else failed += 1;
  }
  return { scanned: (data || []).length, sent, failed, skipped };
}

export async function retryOutboxMessage(id: string): Promise<{ ok: boolean; error?: string; status?: string }> {
  const admin = adminClient();
  if (!admin) return { ok: false, error: 'Mail store unavailable' };
  const { data, error } = await admin.from('mail_outbox').select('*').eq('id', id).maybeSingle();
  if (error || !data) return { ok: false, error: 'Outbox row not found' };
  await admin
    .from('mail_outbox')
    .update({
      status: 'queued',
      attempts: 0,
      next_attempt_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  const result = await attemptOutboxSend(admin, { ...(data as OutboxRow), status: 'queued', attempts: 0 });
  return { ok: result.sent, error: result.error, status: result.status };
}
