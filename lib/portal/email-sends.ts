/**
 * Customer-visible send records. Bodies stay off the portal payload.
 */

export type EmailSendPublic = {
  id: string;
  source: 'outbox' | 'log';
  recipient: string;
  subject: string;
  template: string | null;
  status: string;
  attempts: number | null;
  sent_at: string | null;
  created_at: string | null;
};

export function publicEmailSend(row: Record<string, unknown>, source: 'outbox' | 'log'): EmailSendPublic {
  return {
    id: String(row.id || ''),
    source,
    recipient: String(row.recipient || ''),
    subject: String(row.subject || ''),
    template: row.template ? String(row.template) : null,
    status: String(row.status || 'recorded'),
    attempts: row.attempts == null ? null : Number(row.attempts) || 0,
    sent_at: row.sent_at ? String(row.sent_at) : null,
    created_at: row.created_at ? String(row.created_at) : null,
  };
}

export function mergeEmailSends(outbox: EmailSendPublic[], logs: EmailSendPublic[]): EmailSendPublic[] {
  const seen = new Set<string>();
  const merged: EmailSendPublic[] = [];
  for (const row of [...outbox, ...logs]) {
    const key = `${row.recipient}|${row.subject}|${row.created_at || ''}|${row.template || ''}`;
    if (seen.has(row.id) || seen.has(key)) continue;
    seen.add(row.id);
    seen.add(key);
    merged.push(row);
  }
  return merged.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
}
