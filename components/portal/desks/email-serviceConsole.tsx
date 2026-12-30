'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { bucketCountsByDay } from '@/lib/portal/desk-series';
import type { EmailSendPublic } from '@/lib/portal/email-sends';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { CONTACT } from '@/lib/contact';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';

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

const HONESTY =
  'Email Service lists mailboxes from /api/portal/email and send records from /api/portal/email-sends. This is not a live global mail fleet.';

export function EmailServiceConsole({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById('email-service');
  const leaves = service ? leavesForService(service) : [];
  const known = leaf === 'overview' || leaves.some((item) => item.id === leaf);
  const [services, setServices] = useState<EmailService[]>([]);
  const [mailboxes, setMailboxes] = useState<MailboxRow[]>([]);
  const [sends, setSends] = useState<EmailSendPublic[]>([]);
  const [honesty, setHonesty] = useState(HONESTY);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [localPart, setLocalPart] = useState('');
  const [password, setPassword] = useState('');
  const [forwardTo, setForwardTo] = useState('');
  const [quotaMb, setQuotaMb] = useState('1024');

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const [mailRes, sendRes] = await Promise.all([
      fetch('/api/portal/email', { cache: 'no-store' }),
      fetch('/api/portal/email-sends', { cache: 'no-store' }),
    ]);
    const json = await mailRes.json().catch(() => ({}));
    const sendJson = await sendRes.json().catch(() => null);
    if (!mailRes.ok) {
      setServices([]);
      setMailboxes([]);
      setSends([]);
      setError(apiErrorMessage(json, 'Email Service records could not be loaded.'));
      setLoading(false);
      return;
    }
    const nextServices = Array.isArray(json.services) ? (json.services as EmailService[]) : [];
    setServices(nextServices);
    setMailboxes(Array.isArray(json.mailboxes) ? (json.mailboxes as MailboxRow[]) : []);
    setHonesty(typeof json.honesty === 'string' ? json.honesty : HONESTY);
    setServiceId((prev) => prev || nextServices[0]?.id || '');
    if (!sendRes.ok) {
      setSends([]);
      setError(apiErrorMessage(sendJson, 'Send records could not be loaded.'));
    } else {
      setSends(Array.isArray(sendJson?.data?.sends) ? (sendJson.data.sends as EmailSendPublic[]) : []);
      setError('');
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/email-service', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(() => services.find((row) => row.id === serviceId) || null, [services, serviceId]);
  const connected = services.some((row) => row.credentialsReady);
  const sendSeries = useMemo(
    () =>
      bucketCountsByDay(
        sends.map((row) => ({ ...row, created_at: row.sent_at || row.created_at })),
        {
          failed: (row) => /fail|dead|skip|suppress/i.test(String(row.status || '')),
        },
      ),
    [sends],
  );
  const filteredSends = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sends;
    return sends.filter((row) =>
      [row.recipient, row.subject, row.template, row.status, row.source].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [sends, search]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mailboxes;
    return mailboxes.filter((row) =>
      [row.local_part, row.domain, row.forward_to, row.status].some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [mailboxes, search]);

  const storedUsed = mailboxes.reduce((sum, row) => sum + (typeof row.storage_used_mb === 'number' ? row.storage_used_mb : 0), 0);
  const hasStoredUsed = mailboxes.some((row) => typeof row.storage_used_mb === 'number');
  const failedSends = sends.filter((row) => /fail|dead|skip|suppress/i.test(String(row.status || ''))).length;

  const runAction = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    setMessage('');
    const res = await fetch('/api/portal/server-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, serviceId, ...payload }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessage(apiErrorMessage(json, 'The mailbox action failed.'));
      return;
    }
    setMessage(typeof json.message === 'string' ? json.message : 'Saved.');
    setPassword('');
    await load({ silent: true });
  };

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Email Service." />;
  }

  const canCreate = Boolean(selected?.credentialsReady && selected?.domainReady && localPart.trim());

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Email Service"
        description={honesty}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Email Service' },
        ]}
        actions={
          <>
            <Link href="/portal/email" className="console-btn">
              Email routing
            </Link>
            <ConsoleBtn onClick={() => void load()} disabled={loading}>
              Refresh
            </ConsoleBtn>
          </>
        }
      />
      <ConsoleTabs
        items={(leaves.length ? leaves : [{ id: 'overview', href: '/portal/email-service', label: 'Overview' }]).map((item) => ({
          href: item.href,
          label: item.label,
          active: item.id === leaf,
        }))}
      />
      <ProviderStatusBanner
        connected={connected}
        provider="Mail panel"
        detail={
          connected
            ? 'Recorded credentials are present on at least one email service. Mailbox writes still depend on the panel accepting them.'
            : 'Mailbox create and remove wait for recorded credentials. Send history still loads from mail_outbox and email_log.'
        }
      />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <HonestMeter label="Email services" value={services.length} />
        <HonestMeter label="Mailboxes" value={mailboxes.length} />
        <HonestMeter label="Send records" value={sends.length} />
        <HonestMeter label="Failed sends" value={sends.length ? failedSends : null} />
        <HonestMeter label="Stored mailbox MB" value={hasStoredUsed ? storedUsed : null} />
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {message ? <p className="text-sm text-text-secondary-v4">{message}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading Email Service…</p> : null}
      <p className="text-[11px] text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · Help {CONTACT.email.support}
      </p>

      {(leaf === 'overview' || leaf === 'mailboxes' || leaf === 'settings') && !loading ? (
        <section className="rounded border border-hairline p-4 space-y-3">
          <h2 className="text-sm font-semibold">Create a mailbox</h2>
          {services.length === 0 ? (
            <ConsoleEmpty
              title="No email service on this account"
              hint="Buy an email plan, wait for credentials, then save a domain before creating a mailbox."
              action={
                <Link href="/vaulthost/email" className="console-btn" data-variant="primary">
                  Open email plans
                </Link>
              }
            />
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
                <select
                  className="w-full rounded border border-hairline bg-background px-3 py-2"
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  {services.map((row) => (
                    <option key={row.id} value={row.id}>
                      {(row.plan_name || row.plan_id || 'Email')} · {row.domain || 'domain not saved'} · {row.status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                <span>Local part</span>
                <input
                  className="w-full rounded border border-hairline bg-background px-3 py-2"
                  value={localPart}
                  onChange={(e) => setLocalPart(e.target.value)}
                  placeholder="accounts"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span>Password</span>
                <input
                  className="w-full rounded border border-hairline bg-background px-3 py-2"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span>Forward to (optional)</span>
                <input
                  className="w-full rounded border border-hairline bg-background px-3 py-2"
                  value={forwardTo}
                  onChange={(e) => setForwardTo(e.target.value)}
                  placeholder="name@example.com"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span>Quota MB</span>
                <input
                  className="w-full rounded border border-hairline bg-background px-3 py-2"
                  type="number"
                  min={256}
                  max={20480}
                  value={quotaMb}
                  onChange={(e) => setQuotaMb(e.target.value)}
                />
              </label>
              <div className="md:col-span-2 flex flex-wrap gap-3">
                <ConsoleBtn variant="primary" type="submit" disabled={busy || !canCreate}>
                  Create mailbox
                </ConsoleBtn>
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

      {leaf === 'settings' ? (
        <p className="text-sm text-text-secondary-v4">
          Mailbox writes go through /api/portal/server-action. Routing and forwards stay on{' '}
          <Link href="/portal/email" className="text-signal">
            /portal/email
          </Link>
          . Publish MX, SPF, DKIM, and DMARC at the domain owner.
        </p>
      ) : null}

      {(leaf === 'overview' || leaf === 'sends') && !loading ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Send records</h2>
          <DeskBarChart
            title="Sends by day"
            points={sendSeries}
            emptyHint="Empty stays empty until this deployment records a send to this account email."
          />
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter send records" />
          {filteredSends.length === 0 ? (
            <ConsoleEmpty
              title="No send records"
              hint="Empty stays empty until mail_outbox or email_log records a send for this account."
            />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Recipient</th>
                    <th>Subject</th>
                    <th>Template</th>
                    <th>Status</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSends.map((row) => (
                    <tr key={`${row.source}-${row.id}`}>
                      <td className="whitespace-nowrap">{row.sent_at || row.created_at || '—'}</td>
                      <td>{row.recipient}</td>
                      <td>{row.subject}</td>
                      <td>{row.template || '—'}</td>
                      <td>{row.status}</td>
                      <td>{row.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {(leaf === 'overview' || leaf === 'mailboxes') && !loading ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter mailboxes" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No mailboxes" hint="Empty stays empty until a mailbox is created." />
          ) : (
            filtered.map((row) => {
              const owner = services.find((item) => (item.domain || '').toLowerCase() === row.domain.toLowerCase()) || selected;
              return (
                <div key={row.id} className="flex items-center justify-between gap-3 rounded border border-hairline p-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {row.local_part}@{row.domain}
                    </p>
                    <p className="text-xs text-text-muted-v4">
                      {row.forward_to || 'no forward'} · {row.status || 'recorded'}
                      {typeof row.storage_used_mb === 'number' ? ` · stored ${row.storage_used_mb} MB` : ''}
                      {typeof row.storage_quota_mb === 'number' ? ` / ${row.storage_quota_mb} MB` : ''}
                    </p>
                  </div>
                  <ConsoleBtn
                    variant="danger"
                    disabled={busy || !owner?.id}
                    onClick={() => void runAction('delete_email_account', { accountId: row.id, serviceId: owner?.id })}
                  >
                    Remove
                  </ConsoleBtn>
                </div>
              );
            })
          )}
        </section>
      ) : null}
    </div>
  );
}

export default EmailServiceConsole;
