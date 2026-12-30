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

export type AccountEmailSendRead = {
  sends: EmailSendPublic[];
  source: 'mail_outbox' | 'email_log' | 'mail_outbox+email_log' | 'none' | 'unavailable';
  unavailable: boolean;
};

type SendQueryResult = { data: unknown; error: { message?: string } | null };

type SendQuery = {
  ilike: (column: string, value: string) => SendQuery;
  in: (column: string, values: string[]) => SendQuery;
  order: (column: string, options: { ascending: boolean }) => SendQuery;
  limit: (count: number) => PromiseLike<SendQueryResult>;
};

export type SendClient = {
  from: (table: string) => {
    select: (columns: string) => SendQuery;
  };
};

const OUTBOX_SELECT = 'id, recipient, subject, template, status, attempts, sent_at, created_at, related_id';
const LOG_SELECT = 'id, recipient, subject, template, status, created_at, related_id';
const SEND_LIMIT = 100;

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

function asRows(data: unknown): Array<Record<string, unknown>> {
  return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
}

function uniqueIds(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const id = value.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(0, 200);
}

function uniqueRecipients(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const email = value.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out.slice(0, 200);
}

function rowBelongsToAccount(
  row: Record<string, unknown>,
  accountEmail: string,
  relatedIds: Set<string>,
  mailboxRecipients: Set<string>,
): boolean {
  const recipient = String(row.recipient || '').trim().toLowerCase();
  if (accountEmail && recipient === accountEmail) return true;
  if (recipient && mailboxRecipients.has(recipient)) return true;
  const related = row.related_id == null ? '' : String(row.related_id).trim();
  return Boolean(related && relatedIds.has(related));
}

async function readTable(
  supabase: SendClient,
  table: 'mail_outbox' | 'email_log',
  select: string,
  filters: { email: string; relatedIds: string[]; mailboxRecipients: string[] },
): Promise<{ rows: Array<Record<string, unknown>>; error: boolean }> {
  const queries: Array<PromiseLike<SendQueryResult>> = [];
  if (filters.email) {
    queries.push(
      supabase.from(table).select(select).ilike('recipient', filters.email).order('created_at', { ascending: false }).limit(SEND_LIMIT),
    );
  }
  if (filters.relatedIds.length) {
    queries.push(
      supabase.from(table).select(select).in('related_id', filters.relatedIds).order('created_at', { ascending: false }).limit(SEND_LIMIT),
    );
  }
  if (filters.mailboxRecipients.length) {
    queries.push(
      supabase
        .from(table)
        .select(select)
        .in('recipient', filters.mailboxRecipients)
        .order('created_at', { ascending: false })
        .limit(SEND_LIMIT),
    );
  }
  if (!queries.length) return { rows: [], error: false };

  const results = await Promise.all(queries);
  const rows: Array<Record<string, unknown>> = [];
  let anyOk = false;
  let anyError = false;
  for (const result of results) {
    if (result.error) {
      anyError = true;
      continue;
    }
    anyOk = true;
    rows.push(...asRows(result.data));
  }
  return { rows, error: anyError && !anyOk };
}

/**
 * Reads stored send rows for this account. Empty stays empty.
 * Status is the stored provider result; this helper does not invent sends or delivery.
 */
export async function readAccountEmailSends(
  supabase: SendClient,
  input: { email: string; relatedIds: string[]; mailboxRecipients: string[] },
): Promise<AccountEmailSendRead> {
  const email = input.email.trim().toLowerCase();
  const relatedIds = uniqueIds(input.relatedIds);
  const mailboxRecipients = uniqueRecipients(input.mailboxRecipients);
  const relatedSet = new Set(relatedIds);
  const mailboxSet = new Set(mailboxRecipients);

  const [outbox, logs] = await Promise.all([
    readTable(supabase, 'mail_outbox', OUTBOX_SELECT, { email, relatedIds, mailboxRecipients }),
    readTable(supabase, 'email_log', LOG_SELECT, { email, relatedIds, mailboxRecipients }),
  ]);

  if (outbox.error && logs.error) {
    return { sends: [], source: 'unavailable', unavailable: true };
  }

  const outboxRows = outbox.rows
    .filter((row) => rowBelongsToAccount(row, email, relatedSet, mailboxSet))
    .map((row) => publicEmailSend(row, 'outbox'));
  const logRows = logs.rows
    .filter((row) => rowBelongsToAccount(row, email, relatedSet, mailboxSet))
    .map((row) => publicEmailSend(row, 'log'));

  return {
    sends: mergeEmailSends(outboxRows, logRows),
    source: outbox.error ? 'email_log' : logs.error ? 'mail_outbox' : 'mail_outbox+email_log',
    unavailable: false,
  };
}
