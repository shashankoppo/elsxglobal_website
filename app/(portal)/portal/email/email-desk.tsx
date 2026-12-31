'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Mail, RefreshCw } from 'lucide-react';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';
import { useDeskSync } from '@/hooks/use-desk-sync';
import type { EmailSendPublic } from '@/lib/portal/email-sends';

const DESK_WORKFLOW_ID = 'email-routing';

type EmailService = {
  id: string;
  plan_id: string | null;
  plan_name: string | null;
  domain: string | null;
  status: string | null;
  credentialsReady: boolean;
  domainReady: boolean;
};

type MailboxRow = {
  id: string;
  domain: string;
  local_part: string;
  forward_to: string | null;
  storage_quota_mb: number | null;
  storage_used_mb: number | null;
  status: string | null;
  created_at: string | null;
};

export function EmailRoutingDesk({ leaf = 'overview' }: { leaf?: string }) {
  const [services, setServices] = useState<EmailService[]>([]);
  const [mailboxes, setMailboxes] = useState<MailboxRow[]>([]);
  const [sends, setSends] = useState<EmailSendPublic[]>([]);
  const [sendSource, setSendSource] = useState('');
  const [sendsUnavailable, setSendsUnavailable] = useState(false);
  const [workflow, setWorkflow] = useState<string[]>([]);
  const [honesty, setHonesty] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [localPart, setLocalPart] = useState('');
  const [password, setPassword] = useState('');
  const [forwardTo, setForwardTo] = useState('');
  const [quotaMb, setQuotaMb] = useState('1024');
  const [forwardLocal, setForwardLocal] = useState('');
  const [forwardDest, setForwardDest] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const res = await fetch('/api/portal/email/', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof json.error === 'string' ? json.error : 'Could not load the email desk');
      setLoading(false);
      return;
    }
    const nextServices = Array.isArray(json.services) ? (json.services as EmailService[]) : [];
    setServices(nextServices);
    setMailboxes(Array.isArray(json.mailboxes) ? (json.mailboxes as MailboxRow[]) : []);
    setSends(Array.isArray(json.sends) ? (json.sends as EmailSendPublic[]) : []);
    setSendSource(typeof json.sendSource === 'string' ? json.sendSource : '');
    setSendsUnavailable(Boolean(json.sendsUnavailable));
    setWorkflow(Array.isArray(json.workflow) ? json.workflow : []);
    setHonesty(typeof json.honesty === 'string' ? json.honesty : '');
    setServiceId((prev) => prev || nextServices[0]?.id || '');
    setError('');
    setLoading(false);
  }, []);

  useDeskSync({ path: '/portal/email', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(() => services.find((row) => row.id === serviceId) || null, [services, serviceId]);
  const connected = Boolean(selected?.credentialsReady);
  const canCreate = Boolean(selected?.credentialsReady && selected?.domainReady && localPart.trim());
  const forwards = mailboxes.filter((row) => row.forward_to);

  const serviceForMailbox = (row: MailboxRow) =>
    services.find((service) => (service.domain || '').toLowerCase() === row.domain.toLowerCase()) || selected || services[0] || null;

  const runAction = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    setMessage('');
    const res = await fetch('/api/portal/server-action/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, serviceId, ...payload }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessage(typeof json.error === 'string' ? json.error : 'The mailbox action failed.');
      return false;
    }
    setMessage(typeof json.message === 'string' ? json.message : 'Done');
    setPassword('');
    await load();
    return true;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-signal">Email routing</p>
          <h1 className="text-2xl font-semibold text-text-primary-v4">
            {leaf === 'overview' ? 'Mailbox desk' : leaf === 'mailboxes' || leaf === 'records' ? 'Mailboxes' : leaf === 'forwards' ? 'Forwards' : `Mailbox ${leaf}`}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-text-secondary-v4">
            Create mailboxes and optional forwards after credentials and a domain exist. Passwords are not listed back.
            Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-sm">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <ProviderStatusBanner
        connected={connected}
        provider="Mail panel"
        detail={
          selected
            ? connected
              ? 'Mailbox credentials are recorded on the selected email service.'
              : 'Credentials are not recorded on this service yet. Mailbox rows stay visible.'
            : 'No email service is on this account. Mailbox inventory stays visible when rows exist.'
        }
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-5">
        <HonestMeter label="Services" value={loading ? null : services.length} />
        <HonestMeter label="Mailboxes" value={loading ? null : mailboxes.length} />
        <HonestMeter label="Forwards" value={loading ? null : forwards.length} />
        <HonestMeter label="Used MB" value={loading ? null : mailboxes.reduce((sum, row) => sum + (row.storage_used_mb || 0), 0)} />
        <HonestMeter label="Send records" value={loading || sendsUnavailable ? null : sends.length} />
      </div>

      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {message ? <p className="text-sm text-text-secondary-v4">{message}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading the email desk…</p> : null}
      {honesty ? <p className="rounded-xl border border-hairline bg-ink-surface p-4 text-sm text-text-secondary-v4">{honesty}</p> : null}

      {!['overview', 'mailboxes', 'forwards', 'settings', 'records', 'events'].includes(leaf) ? (
        <p className="text-sm text-text-secondary-v4">That email leaf is not on this desk. Use Overview, Mailboxes, Forwards, or Settings.</p>
      ) : null}

      {leaf === 'events' ? (
        <section className="rounded-2xl border border-hairline overflow-hidden">
          <div className="border-b border-hairline px-5 py-3">
            <h2 className="font-semibold">Send log</h2>
            <p className="mt-1 text-sm text-text-secondary-v4">
              Rows come from mail_outbox and email_log for this account. Status is the stored provider result.
              {sendSource ? ` Source: ${sendSource}.` : ''}
            </p>
          </div>
          {loading ? null : sendsUnavailable ? (
            <p className="p-5 text-sm text-text-secondary-v4">Send records could not be loaded from the stored tables.</p>
          ) : sends.length === 0 ? (
            <p className="p-5 text-sm text-text-secondary-v4">No send records for this account. Empty stays empty.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-ink-surface text-text-muted-v4">
                  <tr>
                    <th className="px-4 py-2 text-left">When</th>
                    <th className="px-4 py-2 text-left">Recipient</th>
                    <th className="px-4 py-2 text-left">Subject</th>
                    <th className="px-4 py-2 text-left">Template</th>
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-left">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {sends.map((row) => (
                    <tr key={`${row.source}-${row.id}`} className="border-t border-hairline">
                      <td className="px-4 py-3 whitespace-nowrap">{row.sent_at || row.created_at || '—'}</td>
                      <td className="px-4 py-3">{row.recipient || '—'}</td>
                      <td className="px-4 py-3">{row.subject || '—'}</td>
                      <td className="px-4 py-3">{row.template || '—'}</td>
                      <td className="px-4 py-3">{row.status || 'recorded'}</td>
                      <td className="px-4 py-3">{row.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'mailboxes' || leaf === 'records' || leaf === 'settings') ? (
        <section className="grid gap-3 md:grid-cols-4">
          {workflow.map((step, index) => (
            <article key={step} className="rounded-2xl border border-hairline p-4">
              <p className="text-[11px] uppercase tracking-[0.16em] text-signal">Step {index + 1}</p>
              <p className="mt-2 text-sm text-text-secondary-v4">{step}</p>
            </article>
          ))}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'mailboxes' || leaf === 'records') ? (
        <section className="rounded-2xl border border-hairline p-5 space-y-4">
          <h2 className="text-lg font-semibold">Create a mailbox</h2>
          {loading ? null : services.length === 0 ? (
            <p className="text-sm text-text-secondary-v4">
              No email service is on this account yet.{' '}
              <Link href="/vaulthost/email/" className="text-signal">Open email SKUs</Link>
            </p>
          ) : (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                void runAction('create_email_account', {
                  localPart,
                  password,
                  forward_to: forwardTo,
                  quota_mb: Number(quotaMb) || 1024,
                });
              }}
            >
              <label className="space-y-1 text-sm">
                <span>Email service</span>
                <select className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                  {services.map((row) => (
                    <option key={row.id} value={row.id}>
                      {(row.plan_name || row.plan_id || 'Email')} · {row.domain || 'domain not saved'} · {row.status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span>Local part</span>
                <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" value={localPart} onChange={(e) => setLocalPart(e.target.value)} placeholder="accounts" />
              </label>
              <label className="space-y-1 text-sm">
                <span>Password</span>
                <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span>Forward to (optional)</span>
                <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" value={forwardTo} onChange={(e) => setForwardTo(e.target.value)} placeholder="name@example.com" />
              </label>
              <label className="space-y-1 text-sm">
                <span>Quota MB</span>
                <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" type="number" min={256} max={20480} value={quotaMb} onChange={(e) => setQuotaMb(e.target.value)} />
              </label>
              <div className="md:col-span-2 flex flex-wrap gap-3">
                <button type="submit" disabled={busy || !canCreate} className="v4-btn-primary px-4 py-2 text-sm">
                  Create mailbox
                </button>
                {selected && !selected.credentialsReady ? (
                  <p className="text-sm text-text-muted-v4">Credentials are not recorded on this service yet.</p>
                ) : null}
                {selected && selected.credentialsReady && !selected.domainReady ? (
                  <p className="text-sm text-text-muted-v4">Save a domain on the service before creating a mailbox.</p>
                ) : null}
              </div>
            </form>
          )}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'forwards' || leaf === 'settings') ? (
        <section className="rounded-2xl border border-hairline p-5 space-y-4">
          <h2 className="text-lg font-semibold">Create a forward-only mailbox</h2>
          <p className="text-sm text-text-secondary-v4">
            The mail panel accepts a destination on create. There is no separate update-forward API on this desk, so a new mailbox row is created with the forward.
          </p>
          <form
            className="grid gap-3 md:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              void runAction('create_email_account', {
                localPart: forwardLocal,
                password: '',
                forward_to: forwardDest,
                quota_mb: 256,
              }).then((ok) => {
                if (ok) {
                  setForwardLocal('');
                  setForwardDest('');
                }
              });
            }}
          >
            <label className="space-y-1 text-sm">
              <span>Local part</span>
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" value={forwardLocal} onChange={(e) => setForwardLocal(e.target.value)} placeholder="sales" />
            </label>
            <label className="space-y-1 text-sm">
              <span>Forward to</span>
              <input className="w-full rounded-xl border border-hairline bg-ink px-3 py-2" value={forwardDest} onChange={(e) => setForwardDest(e.target.value)} placeholder="name@example.com" required />
            </label>
            <div className="flex items-end">
              <button type="submit" disabled={busy || !selected?.credentialsReady || !selected?.domainReady || !forwardLocal.trim() || !forwardDest.trim()} className="v4-btn-primary px-4 py-2 text-sm">
                Save forward
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {leaf !== 'events' && ['overview', 'mailboxes', 'forwards', 'settings', 'records'].includes(leaf) ? (
        <section className="rounded-2xl border border-hairline overflow-hidden">
          <div className="flex items-center gap-2 border-b border-hairline px-5 py-3">
            <Mail className="h-4 w-4 text-signal" />
            <h2 className="font-semibold">Mailboxes on this account</h2>
          </div>
          {loading ? null : mailboxes.length === 0 ? (
            <p className="p-5 text-sm text-text-secondary-v4">No mailbox rows yet. An empty desk is the honest empty state.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-ink-surface text-text-muted-v4">
                  <tr>
                    <th className="px-4 py-2 text-left">Address</th>
                    <th className="px-4 py-2 text-left">Forward</th>
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-left">Quota MB</th>
                    <th className="px-4 py-2 text-left">Used MB</th>
                    <th className="px-4 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mailboxes.map((row) => {
                    const owner = serviceForMailbox(row);
                    return (
                      <tr key={row.id} className="border-t border-hairline">
                        <td className="px-4 py-3">{row.local_part}@{row.domain}</td>
                        <td className="px-4 py-3">{row.forward_to || '—'}</td>
                        <td className="px-4 py-3">{row.status || '—'}</td>
                        <td className="px-4 py-3">{row.storage_quota_mb ?? '—'}</td>
                        <td className="px-4 py-3">{row.storage_used_mb ?? '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={busy || !owner?.id}
                            className="text-signal"
                            onClick={() => void runAction('delete_email_account', { accountId: row.id, serviceId: owner?.id })}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
