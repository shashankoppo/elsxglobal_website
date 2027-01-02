'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Send } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { useAdmin } from '../layout-client';

type TabId = 'queue' | 'log' | 'templates' | 'compose' | 'suppressions' | 'mailboxes';

type MailRow = {
  id: string;
  recipient?: string;
  subject?: string;
  template?: string;
  status?: string;
  attempts?: number;
  last_error?: string | null;
  created_at?: string;
};

type TemplateRow = {
  id: string;
  trigger: string;
  audience: string;
  required: readonly string[] | string[];
};

type SuppressionRow = {
  email: string;
  reason?: string;
  created_at?: string;
};

type MailboxRow = {
  id: string;
  user_id?: string;
  domain?: string;
  local_part?: string;
  forward_to?: string | null;
  storage_quota_mb?: number | null;
  status?: string | null;
  created_at?: string;
};

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'queue', label: 'Outbox' },
  { id: 'log', label: 'Send log' },
  { id: 'templates', label: 'Templates' },
  { id: 'compose', label: 'Compose' },
  { id: 'suppressions', label: 'Suppressions' },
  { id: 'mailboxes', label: 'Mailboxes' },
];

export function MailDesk() {
  const adminCtx = useAdmin();
  const permissions: string[] = adminCtx?.admin?.permissions || [];
  const canSend = permissions.includes('admin.tickets.write') || permissions.includes('admin.site_settings');
  const canControl = permissions.includes('admin.site_settings');

  const [tab, setTab] = useState<TabId>('queue');
  const [emails, setEmails] = useState<MailRow[]>([]);
  const [outbox, setOutbox] = useState<MailRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [suppressions, setSuppressions] = useState<SuppressionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [mailStatus, setMailStatus] = useState<{
    appTransportReady?: boolean;
    smtpHostSet?: boolean;
    resendSet?: boolean;
    queued?: number;
    dead?: number;
    mailboxAdapter?: string;
    mailboxCount?: number;
    authServiceNote?: string;
    configureHref?: string;
  } | null>(null);
  const [mailboxes, setMailboxes] = useState<MailboxRow[]>([]);
  const [mailboxSearch, setMailboxSearch] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ event: string; subject: string; html: string; text: string } | null>(null);
  const [templateDraft, setTemplateDraft] = useState({ subject: '', bodyHtml: '', bodyText: '' });
  const [compose, setCompose] = useState({ to: '', subject: '', message: '' });
  const [suppressForm, setSuppressForm] = useState({ email: '', reason: 'manual' });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await adminFetch('get-email-log');
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((body as { error?: string }).error || `Failed to load mail desk (${res.status})`);
      setEmails([]);
      setOutbox([]);
      setTemplates([]);
      setSuppressions([]);
      setMailboxes([]);
    } else {
      setEmails((body as { data?: MailRow[] }).data || []);
      setOutbox((body as { outbox?: MailRow[] }).outbox || []);
      setTemplates((body as { templates?: TemplateRow[] }).templates || []);
      setSuppressions((body as { suppressions?: SuppressionRow[] }).suppressions || []);
      setMailboxes((body as { mailboxes?: MailboxRow[] }).mailboxes || []);
      setMailStatus((body as { mail?: typeof mailStatus }).mail || null);
    }
    setLoading(false);
  }, []);

  const runMailAction = async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(action);
    setActionMsg('');
    const res = await adminFetch(action, payload);
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setActionMsg((body as { error?: string }).error || `${action} failed`);
      return false;
    }
    setActionMsg((body as { message?: string }).message || 'Done');
    await load();
    return true;
  };

  const openPreview = async (event: string, extra?: Record<string, unknown>) => {
    setBusy(`preview:${event}`);
    const res = await adminFetch('preview-mail-template', { event, ...(extra || {}) });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setActionMsg((body as { error?: string }).error || 'Preview failed');
      return;
    }
    const override = (body as { override?: { subject?: string; body_html?: string; body_text?: string } | null }).override;
    setPreview({
      event,
      subject: String((body as { subject?: string }).subject || event),
      html: String((body as { html?: string }).html || ''),
      text: String((body as { text?: string }).text || ''),
    });
    setTemplateDraft({
      subject: String(override?.subject || (body as { subject?: string }).subject || ''),
      bodyHtml: String(override?.body_html || (body as { html?: string }).html || ''),
      bodyText: String(override?.body_text || (body as { text?: string }).text || ''),
    });
  };

  const saveTemplate = async () => {
    if (!preview) return;
    const ok = await runMailAction('save-mail-template', {
      event: preview.event,
      subject: templateDraft.subject,
      bodyHtml: templateDraft.bodyHtml,
      bodyText: templateDraft.bodyText,
    });
    if (ok) await openPreview(preview.event);
  };

  const resetTemplate = async () => {
    if (!preview) return;
    const ok = await runMailAction('reset-mail-template', { event: preview.event });
    if (ok) await openPreview(preview.event);
  };

  useEffect(() => {
    void load();
  }, [load]);

  const filteredLog = useMemo(() => {
    return emails.filter((row) => {
      const needle = search.toLowerCase();
      const matchSearch =
        !needle ||
        String(row.subject || '').toLowerCase().includes(needle) ||
        String(row.recipient || '').toLowerCase().includes(needle) ||
        String(row.template || '').toLowerCase().includes(needle);
      const matchStatus = statusFilter === 'all' || row.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [emails, search, statusFilter]);

  const filteredOutbox = useMemo(() => {
    return outbox.filter((row) => {
      const needle = search.toLowerCase();
      return (
        !needle ||
        String(row.subject || '').toLowerCase().includes(needle) ||
        String(row.recipient || '').toLowerCase().includes(needle)
      );
    });
  }, [outbox, search]);

  const visibleMailboxes = useMemo(() => mailboxes.filter((row) => `${row.local_part || ''}@${row.domain || ''} ${row.forward_to || ''} ${row.status || ''}`.toLowerCase().includes(mailboxSearch.trim().toLowerCase())), [mailboxes, mailboxSearch]);
  const deskMailboxes = useAutoDesk(visibleMailboxes, 'mailboxes', { source: mailboxes, local: true });
  const deskMailOutbox = useAutoDesk(filteredOutbox, 'mail-outbox', { source: outbox });
  const deskMailLog = useAutoDesk(filteredLog, 'mail-log', { source: emails, local: true });
  const deskMailTemplates = useAutoDesk(templates, 'mail-templates', { source: templates, local: true });
  const deskMailSuppressions = useAutoDesk(suppressions, 'mail-suppressions', { source: suppressions, local: true });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="console-header">
        <div>
          <h1>Mail desk</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Transactional templates, staff compose, durable outbox, suppressions, and the send log. Auth OTP mail stays on the auth service.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canControl ? (
            <>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void runMailAction('send-test-mail')}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40"
              >
                Send test to me
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => {
                  if (!window.confirm('Drain up to 50 queued emails now?')) return;
                  void runMailAction('drain-mail-outbox');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40"
              >
                Drain outbox
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {actionMsg ? <p className="text-[13px] text-muted-foreground">{actionMsg}</p> : null}

      {mailStatus ? (
        <div
          className={`rounded-md border px-3 py-2 text-[13px] ${
            mailStatus.appTransportReady
              ? 'border-green-500/30 bg-green-500/10 text-green-300'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          {mailStatus.appTransportReady
            ? 'App mail transport is configured (SMTP and/or Resend).'
            : 'App mail transport is not configured — queued mail stays on the outbox until SMTP_HOST or RESEND_API_KEY is set.'}{' '}
          SMTP: {mailStatus.smtpHostSet ? 'yes' : 'no'} · Resend: {mailStatus.resendSet ? 'yes' : 'no'}
          {typeof mailStatus.queued === 'number' ? ` · queued/failed ${mailStatus.queued}` : ''}
          {typeof mailStatus.dead === 'number' ? ` · dead ${mailStatus.dead}` : ''}
          {mailStatus.mailboxAdapter ? ` · mailbox adapter ${mailStatus.mailboxAdapter}` : ''}
          {typeof mailStatus.mailboxCount === 'number' ? ` · mailbox rows ${mailStatus.mailboxCount}` : ''}. {mailStatus.authServiceNote}{' '}
          <a href={mailStatus.configureHref || '/admin/settings-platform/'} className="underline">
            Email &amp; API settings
          </a>
        </div>
      ) : null}

      {loadError ? (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{loadError}</div>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-border/60 pb-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-md px-2.5 py-1.5 text-[12px] ${
              tab === item.id ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted/40'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {(tab === 'queue' || tab === 'log') && (
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by subject, recipient, or template"
            className="flex-1 px-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
          />
          {tab === 'log' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px] w-[160px]"
            >
              <option value="all">All statuses</option>
              <option value="sent">Sent</option>
              <option value="logged">Logged</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
              <option value="suppressed">Suppressed</option>
            </select>
          ) : null}
        </div>
      )}

      {tab === 'queue' ? (
        <div className="rounded-lg bg-background border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <AutoToolbar desk={deskMailOutbox} noSearch><a href="/admin/logs/?source=mail&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
                  <th className="px-4 py-2 font-medium">Recipient</th>
                  <th className="px-4 py-2 font-medium">Subject</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Attempts</th>
                  <th className="px-4 py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {deskMailOutbox.visible.map((row) => (
                  <tr key={row.id} className="border-b border-border/30 last:border-0">
                    <td className="px-4 py-2.5 truncate max-w-[180px] text-muted-foreground">{row.recipient}</td>
                    <td className="px-4 py-2.5 font-medium truncate max-w-[260px]">{row.subject}</td>
                    <td className="px-4 py-2.5">
                      {row.status}
                      {row.last_error ? ` · ${row.last_error}` : ''}
                    </td>
                    <td className="px-4 py-2.5">{row.attempts}</td>
                    <td className="px-4 py-2.5 text-right">
                      {canControl && row.status !== 'sent' ? (
                        <button
                          type="button"
                          className="underline text-xs"
                          disabled={Boolean(busy)}
                          onClick={() => void runMailAction('retry-mail-outbox', { outboxId: row.id })}
                        >
                          Retry
                        </button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredOutbox.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      Outbox is empty.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <DeskPager desk={deskMailOutbox} />
          </div>
        </div>
      ) : null}

      {tab === 'log' ? (
        filteredLog.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5">
            <Send className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-[13px] text-muted-foreground">No emails logged yet.</p>
          </div>
        ) : (
          <div className="rounded-lg bg-background border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <AutoToolbar desk={deskMailLog} noSearch><a href="/admin/logs/?source=email-log&range=all" className="text-[12px] text-primary hover:underline">Full history in Logs</a></AutoToolbar>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
                    <th className="px-4 py-2 font-medium">Recipient</th>
                    <th className="px-4 py-2 font-medium">Subject</th>
                    <th className="px-4 py-2 font-medium">Template</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="text-[12px]">
                  {deskMailLog.visible.map((row) => (
                    <tr key={row.id} className="border-b border-border/30 last:border-0">
                      <td className="px-4 py-2.5 truncate max-w-[180px] text-muted-foreground">{row.recipient}</td>
                      <td className="px-4 py-2.5 font-medium truncate max-w-[260px]">{row.subject}</td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground">
                          {row.template || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{row.status}</td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">
                        {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <DeskPager desk={deskMailLog} />
            </div>
          </div>
        )
      ) : null}

      {tab === 'templates' ? (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
          <div className="rounded-lg border border-border overflow-hidden">
            <AutoToolbar desk={deskMailTemplates} />
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2">Template</th>
                  <th className="px-3 py-2">Audience</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {deskMailTemplates.visible.map((row) => (
                  <tr key={row.id} className="border-t border-border/40">
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.id}</div>
                      <div className="text-[11px] text-muted-foreground">{row.trigger}</div>
                    </td>
                    <td className="px-3 py-2 uppercase text-[10px] tracking-wide text-muted-foreground">{row.audience}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" className="underline text-xs" disabled={Boolean(busy)} onClick={() => void openPreview(row.id)}>
                        Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={deskMailTemplates} />
          </div>
          <div className="rounded-lg border border-border bg-[#0b1220] min-h-[360px] overflow-hidden">
            {preview ? (
              <>
                <div className="px-3 py-2 border-b border-white/10 text-[12px] text-slate-200">
                  {preview.event} · {preview.subject}
                </div>
                <iframe title="Mail preview" sandbox="" className="w-full h-[280px] bg-[#0b1220]" srcDoc={preview.html} />
                {canControl ? (
                  <div className="p-3 space-y-2 bg-background border-t border-border">
                    <input className="w-full rounded border border-border bg-background px-3 py-2 text-sm" value={templateDraft.subject} onChange={(e) => setTemplateDraft({ ...templateDraft, subject: e.target.value })} />
                    <textarea className="w-full min-h-[80px] rounded border border-border bg-background px-3 py-2 text-xs" value={templateDraft.bodyText} onChange={(e) => setTemplateDraft({ ...templateDraft, bodyText: e.target.value })} />
                    <textarea className="w-full min-h-[80px] rounded border border-border bg-background px-3 py-2 text-xs font-mono" value={templateDraft.bodyHtml} onChange={(e) => setTemplateDraft({ ...templateDraft, bodyHtml: e.target.value })} />
                    <div className="flex gap-2">
                      <button type="button" className="rounded-md bg-primary text-primary-foreground px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => void saveTemplate()}>Save template</button>
                      <button type="button" className="rounded-md border border-border px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => void resetTemplate()}>Reset to default</button>
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="p-6 text-[13px] text-slate-400">Select a template to render the branded HTML preview.</p>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'compose' ? (
        canSend ? (
          <form
            className="grid lg:grid-cols-2 gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runMailAction('send-staff-mail', compose);
              if (ok) setCompose({ to: '', subject: '', message: '' });
            }}
          >
            <div className="space-y-3 rounded-lg border border-border p-4">
              <input
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                placeholder="Recipient email"
                value={compose.to}
                onChange={(e) => setCompose({ ...compose, to: e.target.value })}
                required
              />
              <input
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                placeholder="Subject"
                value={compose.subject}
                onChange={(e) => setCompose({ ...compose, subject: e.target.value })}
                required
                minLength={3}
              />
              <textarea
                className="w-full min-h-[180px] rounded-md border border-border bg-background px-3 py-2 text-sm"
                placeholder="Message body"
                value={compose.message}
                onChange={(e) => setCompose({ ...compose, message: e.target.value })}
                required
                minLength={2}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md border border-border px-3 py-2 text-sm"
                  onClick={() => void openPreview('staff_notice', compose)}
                >
                  Preview
                </button>
                <button type="submit" disabled={Boolean(busy)} className="rounded-md bg-signal text-black px-3 py-2 text-sm font-semibold disabled:opacity-50">
                  Queue and send
                </button>
              </div>
              <p className="text-[12px] text-muted-foreground">
                The message is HTML-escaped, queued on the durable outbox, then attempted immediately. Suppressed recipients are skipped.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-[#0b1220] min-h-[360px] overflow-hidden">
              {preview?.event === 'staff_notice' ? (
                <iframe title="Compose preview" sandbox="" className="w-full h-[420px] bg-[#0b1220]" srcDoc={preview.html} />
              ) : (
                <p className="p-6 text-[13px] text-slate-400">Preview the branded staff notice before sending.</p>
              )}
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">Your role can read the mail log. Compose requires support or master access.</p>
        )
      ) : null}

      {tab === 'mailboxes' ? (
        <div className="space-y-3">
          <p className="text-[13px] text-muted-foreground">
            Inventory of email_accounts rows. Passwords are not listed. Create still goes through the panel adapter after credentials and a domain exist. Adapter {mailStatus?.mailboxAdapter || 'unconfigured'} is the current shared mail panel setting.
          </p>
          <input
            type="text"
            value={mailboxSearch}
            onChange={(e) => setMailboxSearch(e.target.value)}
            placeholder="Filter by address, domain, or forward"
            className="w-full px-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
          />
          <div className="rounded-lg border border-border overflow-hidden">
            <AutoToolbar desk={deskMailboxes} noSearch />
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2">Address</th>
                  <th className="px-3 py-2">Forward</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Quota MB</th>
                  <th className="px-3 py-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {mailboxes.filter((row) => {
                  const hay = `${row.local_part || ''}@${row.domain || ''} ${row.forward_to || ''} ${row.status || ''}`.toLowerCase();
                  return hay.includes(mailboxSearch.trim().toLowerCase());
                }).length === 0 ? (
                  <tr>
                    <td className="px-3 py-4 text-muted-foreground" colSpan={5}>No mailbox rows stored.</td>
                  </tr>
                ) : (
                  deskMailboxes.visible.map((row) => (
                    <tr key={row.id} className="border-b border-border/40">
                      <td className="px-3 py-2">{row.local_part}@{row.domain}</td>
                      <td className="px-3 py-2">{row.forward_to || '—'}</td>
                      <td className="px-3 py-2">{row.status || '—'}</td>
                      <td className="px-3 py-2">{row.storage_quota_mb ?? '—'}</td>
                      <td className="px-3 py-2">{row.created_at ? new Date(row.created_at).toLocaleString() : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <DeskPager desk={deskMailboxes} />
          </div>
        </div>
      ) : null}

      {tab === 'suppressions' ? (
        <div className="space-y-3">
          {canControl ? (
            <form
              className="flex flex-col sm:flex-row gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runMailAction('suppress-mail-recipient', suppressForm);
                if (ok) setSuppressForm({ email: '', reason: 'manual' });
              }}
            >
              <input
                className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                placeholder="Recipient email"
                value={suppressForm.email}
                onChange={(e) => setSuppressForm({ ...suppressForm, email: e.target.value })}
                required
              />
              <input
                className="sm:w-48 rounded-md border border-border bg-background px-3 py-2 text-sm"
                placeholder="Reason"
                value={suppressForm.reason}
                onChange={(e) => setSuppressForm({ ...suppressForm, reason: e.target.value })}
              />
              <button type="submit" disabled={Boolean(busy)} className="rounded-md border border-border px-3 py-2 text-sm">
                Suppress
              </button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">Suppression changes require master site settings access.</p>
          )}
          <div className="rounded-lg border border-border overflow-hidden">
            <AutoToolbar desk={deskMailSuppressions} />
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Added</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {deskMailSuppressions.visible.map((row) => (
                  <tr key={row.email} className="border-t border-border/40">
                    <td className="px-3 py-2">{row.email}</td>
                    <td className="px-3 py-2">{row.reason || 'manual'}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {canControl ? (
                        <button
                          type="button"
                          className="underline text-xs"
                          disabled={Boolean(busy)}
                          onClick={() => void runMailAction('unsuppress-mail-recipient', { email: row.email })}
                        >
                          Lift
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
                {suppressions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                      No suppressed recipients.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <DeskPager desk={deskMailSuppressions} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
