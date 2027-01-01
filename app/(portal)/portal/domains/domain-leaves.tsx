'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';
import { TransferRequestForm } from '@/components/domains/transfer-request-form';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';
import {
  deskHonesty,
  expiryHint,
  formatRecordedDate,
  isDomainDeskLeaf,
  lockLabel,
  privacyLabel,
  recordedExpiry,
  registrarProviderLabel,
  transferStatusLabel,
} from '@/lib/domains/lifecycleDesk';
import { DomainLifecyclePanel, postDomainAction, type LifecycleDomain } from './lifecycle-panel';
import { DomainRegistrarPanel } from './registrar-panel';

const DESK_WORKFLOW_ID = 'domain-list';

type DomainRow = LifecycleDomain & {
  plan_name?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type RegistrarDesk = {
  provider: string;
  connected: boolean;
  configured: boolean;
  sandbox: boolean;
  message: string;
  capabilities: RegistrarCapabilities;
};

type Activity = {
  id: string;
  service_id?: string | null;
  domain: string;
  operation: string;
  status: string;
  created_at?: string | null;
  response_detail?: string | null;
};

type TransferRow = {
  id: string;
  service_id?: string | null;
  domain: string;
  status: string;
  response_detail?: string | null;
  created_at?: string | null;
};

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'pending', label: 'Pending' },
] as const;

function matchesFilter(row: DomainRow, filter: (typeof FILTERS)[number]['id']) {
  if (filter === 'active') return row.lifecycle === 'active';
  if (filter === 'attention') return ['expiring_soon', 'expired', 'renew_failed'].includes(String(row.lifecycle));
  if (filter === 'pending') return ['pending_registration', 'transfer_pending', 'unconfirmed'].includes(String(row.lifecycle));
  return true;
}

export function DomainLeavesDesk({ leaf }: { leaf: string }) {
  const [rows, setRows] = useState<DomainRow[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [registrar, setRegistrar] = useState<RegistrarDesk | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [dnsOpen, setDnsOpen] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === 'string' ? json.error : 'Could not load domains');
        setLoading(false);
        return;
      }
      const next = Array.isArray(json.services) ? json.services as DomainRow[] : [];
      setRows(next);
      setActivity(Array.isArray(json.activity) ? json.activity : []);
      setTransfers(Array.isArray(json.transfers) ? json.transfers : []);
      setRegistrar(json.registrar && typeof json.registrar === 'object' ? json.registrar as RegistrarDesk : null);
      setSelectedId((prev) => prev || next[0]?.id || '');
      setError('');
    } catch {
      setError('Could not load domains');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('id');
    if (initial) setSelectedId(initial);
  }, []);

  const selected = useMemo(() => rows.find((row) => row.id === selectedId) || rows[0] || null, [rows, selectedId]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => matchesFilter(row, filter) && (!needle || `${row.domain || ''} ${row.lifecycleLabel || ''}`.toLowerCase().includes(needle)));
  }, [rows, query, filter]);

  const known = isDomainDeskLeaf(leaf) || leaf === 'overview';
  if (!known) {
    return <ConsoleEmpty title="Unknown domain page" hint="That domain leaf is not on this portal." />;
  }

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!selected) return { ok: false, message: 'Select a domain first.' };
    return postDomainAction(action, { serviceId: selected.id, ...extra });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-signal">Domain list</p>
          <h1 className="text-2xl font-semibold">
            {leaf === 'records' || leaf === 'domains'
              ? 'Domain records'
              : leaf === 'events'
                ? 'Domain events'
                : leaf === 'lock'
                  ? 'Lock and privacy'
                  : leaf === 'nameservers'
                    ? 'Nameservers'
                    : leaf === 'transfer'
                      ? 'Transfer'
                      : leaf === 'settings'
                        ? 'Registrar settings'
                        : 'Domains'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/portal/domains" className="v4-btn-secondary px-3 py-2 text-sm">Open domain console</Link>
          <Link href="/vaulthost/domains/" className="v4-btn-primary px-3 py-2 text-sm">Register domain</Link>
        </div>
      </div>
      <ProviderStatusBanner
        connected={Boolean(registrar?.connected)}
        provider={registrarProviderLabel(registrar?.provider)}
        detail={registrar?.message || 'Registrar status is loading. Local inventory stays visible.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Domains" value={loading ? null : rows.length} />
        <HonestMeter label="Transfers" value={loading ? null : transfers.length} />
        <HonestMeter label="Activity" value={loading ? null : activity.length} />
        <HonestMeter label="Provider" value={registrar?.provider || null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        {deskHonesty(registrar?.provider)} Help: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
      </p>
      {error ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-hairline p-3 text-sm text-bad">
          {error}
          <button type="button" onClick={() => void load()} className="text-signal">Retry</button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2" aria-label="Loading domains">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-ink-surface-2 animate-pulse" />)}</div>
      ) : null}

      {!loading && (leaf === 'overview' || leaf === 'records' || leaf === 'domains') ? (
        rows.length === 0 ? (
          error ? null : (
            <ConsoleEmpty
              title="No domains yet"
              hint="Register a new domain or transfer one you already own."
              action={<div className="flex gap-2"><Link href="/vaulthost/domains/" className="v4-btn-primary px-4 py-2 text-sm">Find a domain</Link><Link href="/portal/domains/?view=transfers" className="v4-btn-secondary px-4 py-2 text-sm">Transfer a domain</Link></div>}
            />
          )
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Search domains" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your domains" className="min-w-[200px] flex-1 rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" />
              <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-btn border border-hairline bg-ink px-3 py-2 text-sm">
                {FILTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-hairline">
              <table className="w-full text-sm">
                <thead className="bg-ink-surface text-xs text-text-muted-v4">
                  <tr>
                    <th className="px-4 py-3 text-left">Domain</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Expires</th>
                    <th className="px-4 py-3 text-left">Lock</th>
                    <th className="px-4 py-3 text-left">Privacy</th>
                    <th className="px-4 py-3 text-left">Nameservers</th>
                    <th className="px-4 py-3"><span className="sr-only">Manage</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {visible.map((row) => {
                    const expires = recordedExpiry(row.registrar?.expires, row.renewal_date);
                    return (
                      <tr key={row.id} className="hover:bg-ink-surface">
                        <td className="px-4 py-3">
                          <Link href={`/portal/domains/settings/?id=${encodeURIComponent(row.id)}`} className="font-medium hover:text-signal">
                            {row.domain || 'Domain not recorded'}
                          </Link>
                        </td>
                        <td className="px-4 py-3">{row.lifecycleLabel || '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatRecordedDate(expires)}
                          {expiryHint(expires) ? <span className="block text-xs text-text-muted-v4">{expiryHint(expires)}</span> : null}
                        </td>
                        <td className="px-4 py-3">{lockLabel(row.registrar?.locked)}</td>
                        <td className="px-4 py-3">{privacyLabel(row.registrar?.privacy)}</td>
                        <td className="px-4 py-3 text-text-secondary-v4">{(row.registrar?.nameservers || []).join(', ') || 'Not recorded'}</td>
                        <td className="px-4 py-3 text-right">
                          <Link href={`/portal/domains/?id=${encodeURIComponent(row.id)}`} className="v4-btn-secondary px-3 py-1.5 text-xs">Manage</Link>
                        </td>
                      </tr>
                    );
                  })}
                  {visible.length === 0 ? <tr><td colSpan={7} className="px-4 py-8 text-center text-text-muted-v4">No domains match your filters.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : null}

      {!loading && leaf === 'events' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-hairline p-5">
            <h2 className="text-sm font-semibold">Registrar activity</h2>
            {activity.length === 0 ? (
              <ConsoleEmpty title="No domain activity" hint="Empty stays empty until a registrar action is recorded." />
            ) : (
              <ul className="mt-3 divide-y divide-hairline">
                {activity.map((item) => (
                  <li key={item.id} className="py-3 text-sm">
                    <p>{item.operation} · {item.domain} {item.status === 'failed' ? <span className="text-red-500">Failed</span> : null}</p>
                    <p className="text-xs text-text-muted-v4">{item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : ''} {item.response_detail || ''}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border border-hairline p-5">
            <h2 className="text-sm font-semibold">Transfer requests</h2>
            {transfers.length === 0 ? (
              <ConsoleEmpty title="No transfer requests" hint="Submit a domain and authorization code to start an inbound transfer." />
            ) : (
              <ul className="mt-3 divide-y divide-hairline">
                {transfers.map((row) => (
                  <li key={row.id} className="py-3 text-sm">
                    <p className="font-medium">{row.domain}</p>
                    <p className="text-xs text-text-muted-v4">{transferStatusLabel(row.status)}{row.response_detail ? ` · ${row.response_detail}` : ''}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {!loading && leaf === 'transfer' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-hairline p-5">
            <h2 className="text-sm font-semibold">Transfer requests</h2>
            {transfers.length === 0 ? (
              <ConsoleEmpty title="No transfer requests" hint="Submit a domain and authorization code to start an inbound transfer." />
            ) : (
              <ul className="mt-3 divide-y divide-hairline">
                {transfers.map((row) => (
                  <li key={row.id} className="py-3 text-sm">
                    <p className="font-medium">{row.domain}</p>
                    <p className="text-xs text-text-muted-v4">{transferStatusLabel(row.status)}{row.response_detail ? ` · ${row.response_detail}` : ''}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border border-hairline p-5">
            <TransferRequestForm embedded />
          </div>
        </div>
      ) : null}

      {!loading && (leaf === 'settings' || leaf === 'lock' || leaf === 'nameservers') ? (
        selected ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="rounded-2xl border border-hairline p-5 space-y-4">
              <label className="block text-sm">
                Domain
                <select className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>
                  {rows.map((row) => <option key={row.id} value={row.id}>{row.domain || row.id}</option>)}
                </select>
              </label>
              <DomainLifecyclePanel
                row={selected}
                connected={Boolean(registrar?.connected)}
                capabilities={registrar?.capabilities || null}
                connectedMessage={registrar?.message}
                provider={registrar?.provider}
                focus={leaf === 'lock' || leaf === 'nameservers' || leaf === 'settings' ? leaf : 'all'}
                showRenew={leaf === 'settings'}
                showDnsHint={leaf === 'settings'}
                onAction={act}
                onDone={() => void load({ silent: true })}
              />
              {leaf === 'settings' ? (
              <button type="button" onClick={() => setDnsOpen((open) => !open)} className="text-sm text-signal">
                {dnsOpen ? 'Hide registrar DNS' : 'Show registrar DNS'}
              </button>
              ) : null}
              {leaf === 'settings' && dnsOpen ? (
                <DomainRegistrarPanel
                  serviceId={selected.id}
                  domain={(selected.domain || '').toLowerCase()}
                  nameservers={selected.registrar?.nameservers || []}
                  locked={selected.registrar?.locked ?? null}
                  privacy={selected.registrar?.privacy ?? null}
                  registered={selected.registrar?.status === 'registered'}
                  connected={Boolean(registrar?.connected)}
                  capabilities={registrar?.capabilities || null}
                  privacySupported={selected.privacy_supported !== false}
                  dnsOnly
                  onDone={() => void load({ silent: true })}
                />
              ) : null}
            </div>
            {leaf === 'settings' ? (
            <aside className="space-y-4">
              <div className="rounded-2xl border border-hairline p-5">
                <TransferRequestForm embedded />
              </div>
            </aside>
            ) : null}
          </div>
        ) : (
          <ConsoleEmpty
            title="No domain selected"
            hint="Register a domain before changing lock, privacy, nameservers, or the transfer code."
            action={<Link href="/vaulthost/domains/" className="v4-btn-primary px-4 py-2 text-sm">Find a domain</Link>}
          />
        )
      ) : null}
    </div>
  );
}
