export const dynamic = 'force-dynamic';

import { requireAuth } from '@/lib/supabase/auth-helpers';
import { err, ok } from '@/lib/core/api-response';
import { mergeEmailSends, publicEmailSend } from '@/lib/portal/email-sends';

const OUTBOX_SELECT = 'id, recipient, subject, template, status, attempts, sent_at, created_at';
const LOG_SELECT = 'id, recipient, subject, template, status, created_at';

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const email = String(auth.user.email || '').trim();
  if (!email) return ok({ sends: [], source: 'none' });

  const [outbox, logs] = await Promise.all([
    auth.supabase
      .from('mail_outbox')
      .select(OUTBOX_SELECT)
      .ilike('recipient', email)
      .order('created_at', { ascending: false })
      .limit(100),
    auth.supabase
      .from('email_log')
      .select(LOG_SELECT)
      .ilike('recipient', email)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (outbox.error && logs.error) {
    return err('UNAVAILABLE', 'Send records could not be loaded.', { status: 503 });
  }

  const sends = mergeEmailSends(
    ((outbox.data || []) as Array<Record<string, unknown>>).map((row) => publicEmailSend(row, 'outbox')),
    ((logs.data || []) as Array<Record<string, unknown>>).map((row) => publicEmailSend(row, 'log')),
  );

  return ok({
    sends,
    source: outbox.error ? 'email_log' : logs.error ? 'mail_outbox' : 'mail_outbox+email_log',
    honesty:
      'Send records are outbox and email_log rows for this account email. Mailbox inventory is a separate list. Empty stays empty.',
  });
}
