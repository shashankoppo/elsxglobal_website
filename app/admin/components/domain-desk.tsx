'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { DomainAnalyticsView, downloadText } from '@/components/domains/domain-analytics';
import { fieldCls, primaryCls, secondaryCls, type DomainTransport } from '@/components/domains/domain-advanced';
import { ApiUsageSummary, type DomainApiUsageView } from '@/components/domains/domain-console-sections';
import { DomainControls } from '@/components/domains/domain-controls';
import { operationLabel, toCsv, type DomainAnalytics } from '@/lib/domains/analytics';
import { daysUntil } from '@/lib/domains/catalog';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';
import type { PortfolioReport } from '@/lib/domains/portfolio';
import { formatPaise } from '@/lib/i18n/format';

type Domain = {
  id: string; userId: string; email: string; domain: string; status: string; lifecycle: DomainLifecycle; lifecycleLabel: string;
  registrarStatus: string | null; message: string; issuedAt: string | null; renewalDate: string | null; expires: string | null;
  locked: boolean | null; privacy: boolean | null; privacySupported: boolean; nameservers: string[]; forwardUrl: string | null;
  checkedAt: string | null; autoRenew: boolean | null; renewalPaise: number; costPaise: number; frozen: boolean; freezeReason: string; staffNote: string;
};
type Op = { id: string; service_id: string | null; domain: string; operation: string; status: string; response_detail?: string | null; actor?: string | null; created_at?: string | null; email?: string };
type SyncSettings = { enabled: boolean; batchSize: number; staleHours: number; notifyDrift: boolean; refreshWatchlist: boolean; syncCosts: boolean; lowBalanceUsd: number };
type Run = { id: string; trigger: string; status: string; checked: number; changed: number; failed: number; startedAt: string; summary: { balanceUsd?: number; lowBalance?: boolean; error?: string; failures?: Array<{ domain: string; error: string }>; watchlist?: { checked: number; opened: number } | null; costs?: string } };
type Console = {
  domains: Domain[]; analytics: DomainAnalytics; portfolio: PortfolioReport;
  economics: { costedDomains: number; revenuePaise: number; costPaise: number };
  customers: Array<{ userId: string; email: string; domains: number; renewalPaise: number; attention: number; policy: string }>;
  operations: Op[]; transfers: Op[]; registrar: { live: boolean; message: string; sandbox: boolean };
  syncSettings: SyncSettings; runs: Run[]; api: DomainApiUsageView;
  keys: Array<{ id: string; email: string; name: string; prefix: string; scopes: string[]; lastUsedAt: string | null; expiresAt: string | null }>;
  watchlist: Array<{ domain: string; status: string; watchers: number }>;
};
type Recon = { remoteCount: number; localCount: number; unlinked: Array<{ domain: string; expires: string }>; missing: Array<{ id: string; domain: string }>; expiryMismatch: Array<{ id: string; domain: string; local: string; remote: string }> };

export type DomainDeskView = 'overview' | 'domains' | 'transfers' | 'customers' | 'sync' | 'api' | 'activity';

const card = 'rounded-2xl border border-hairline p-4 min-w-0';
const small = 'v4-btn-secondary px-2.5 py-1 text-xs disabled:opacity-50';
const STATUS: Record<DomainLifecycle, [string, string]> = {
  active: ['Active', 'text-emerald-500'], expiring_soon: ['Expiring', 'text-amber-500'], expired: ['Expired', 'text-red-500'],
  renew_failed: ['Renewal failed', 'text-red-500'], pending_registration: ['Registering', 'text-sky-500'],
  transfer_pending: ['Transferring', 'text-sky-500'], unconfirmed: ['Unconfirmed', 'text-text-muted-v4'],
};
const CONTROL = new Set(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code', 'privacy-on', 'privacy-off']);
const BULK: Array<[string, string]> = [['sync', 'Sync'], ['lock', 'Lock'], ['unlock', 'Unlock'], ['privacy-on', 'Privacy on'], ['privacy-off', 'Privacy off'], ['nameservers', 'Set nameservers'], ['auto-renew-on', 'Renewal billing on'], ['auto-renew-off', 'Renewal billing off'], ['register', 'Retry registration']];

const date = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleDateString('en-IN') : '—');
const time = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleString('en-IN') : '—');

async function call(action: string, payload: Record<string, unknown>) {
  const res = await adminFetch(action, payload);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Request failed.');
  return body;
}

const staffTransport: DomainTransport = (action, payload = {}) => {
  const { serviceId, ...rest } = payload;
  if (CONTROL.has(action)) return call('domain-control', { serviceId, domainAction: action, ...rest });
  return call('domain-console', { serviceId, op: action, ...rest });
};

function Stat({ label, value, hint, tone = '' }: { label: string; value: string | number; hint?: string; tone?: string }) {
  return (
    <div className={card}>
      <p className="text-xs text-text-muted-v4">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone}`}>{value}</p>
      {hint ? <p className="text-[11px] text-text-muted-v4">{hint}</p> : null}
    </div>
  );
}

function OpList({ ops }: { ops: Op[] }) {
  if (!ops.length) return <p className="text-sm text-text-muted-v4">No operations recorded.</p>;
  return (
    <ul className="divide-y divide-hairline">
      {ops.map((o) => (
        <li key={o.id} className="py-2 text-sm">
          <p>{operationLabel(o.operation)} <span className="text-text-secondary-v4">· {o.domain}</span>{o.status === 'failed' ? <span className="ml-2 text-xs text-red-500">Failed</span> : null}</p>
          <p className="text-xs text-text-muted-v4 break-words">{time(o.created_at)} · {o.actor || 'system'}{o.response_detail ? ` · ${o.response_detail}` : ''}</p>
        </li>
      ))}
    </ul>
  );
}

export function DomainDesk({ showToast, view, onView }: { showToast: (t: 'success' | 'error', m: string) => void; view: DomainDeskView; onView: (v: DomainDeskView) => void }) {
  const [data, setData] = useState<Console | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState('sync');
  const [bulkNs, setBulkNs] = useState('');
  const [results, setResults] = useState<Array<{ serviceId: string; ok: boolean; message: string }>>([]);
  const [balance, setBalance] = useState('');
  const [recon, setRecon] = useState<Recon | null>(null);
  const [sync, setSync] = useState<SyncSettings | null>(null);
  const [opQuery, setOpQuery] = useState('');
  const [opStatus, setOpStatus] = useState('');
  const [transferStatus, setTransferStatus] = useState('');

  const load = useCallback(async () => {
    try {
      const body = (await call('get-domain-console', {})) as Console;
      setData(body);
      setSync(body.syncSettings);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Domain console could not be loaded.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) { setQ(initial); onView('domains'); }
  }, [onView]);

  const run = async (action: string, payload: Record<string, unknown>, reload = true) => {
    setBusy(true);
    try {
      const body = await call(action, payload);
      if (body.message) showToast('success', body.message);
      if (reload) await load();
      return body;
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'Request failed.');
      return null;
    } finally {
      setBusy(false);
    }
  };
  const op = (name: string, payload: Record<string, unknown> = {}, reload = true) => run('domain-console', { op: name, ...payload }, reload);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.domains || []).filter((d) => (!status || (status === 'frozen' ? d.frozen : d.lifecycle === status))
      && (!needle || `${d.domain} ${d.email} ${d.nameservers.join(' ')}`.toLowerCase().includes(needle)));
  }, [data, q, status]);

  if (!data) return error ? <div className="text-sm text-red-500">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div> : <Loader2 className="h-5 w-5 animate-spin" />;
  const selected = data.domains.find((d) => d.id === selectedId) || null;
  const open = (id: string) => { setSelectedId(id); onView('domains'); };
  const count = (...states: DomainLifecycle[]) => data.domains.filter((d) => states.includes(d.lifecycle)).length;
  const pendingTransfers = data.transfers.filter((t) => t.status === 'pending' || t.status === 'failed').length;
  const lastRun = data.runs[0];
  const lastBalance = data.runs.find((r) => r.summary.balanceUsd != null)?.summary;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${data.registrar.live ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        {data.registrar.message}
        {balance || lastBalance ? <span className={lastBalance?.lowBalance && !balance ? 'text-red-500' : 'text-text-muted-v4'}>· Balance ${balance || lastBalance?.balanceUsd}</span> : null}
      </span>
      <span className="flex gap-2">
        {data.registrar.live ? <button type="button" disabled={busy} className={small} onClick={async () => { const b = await op('balance', {}, false); if (b) setBalance(b.balance); }}>Check balance</button> : null}
        <button type="button" className={`${small} inline-flex items-center gap-1`} onClick={() => void load()}><RefreshCw className="h-3 w-3" /> Refresh</button>
      </span>
    </div>
  );

  return (
    <div className="space-y-4">
      {header}

      {view === 'overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Domains" value={data.domains.length} hint={`${data.customers.length} customers`} />
            <Stat label="Needs attention" value={count('expired', 'renew_failed', 'expiring_soon', 'pending_registration')} hint={`${count('renew_failed')} failed renewals · ${count('pending_registration')} registering`} tone="text-amber-500" />
            <Stat label="Annual renewal value" value={formatPaise(data.portfolio.annualRenewalPaise)} hint={`${formatPaise(data.portfolio.dueNext90Paise)} due in 90 days`} />
            <Stat label="Renewal margin" value={data.economics.costedDomains ? formatPaise(data.economics.revenuePaise - data.economics.costPaise) : '—'} hint={data.economics.costedDomains ? `Across ${data.economics.costedDomains} costed domains` : 'Sync registrar costs in Pricing'} tone="text-emerald-500" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className={card}>
              <div className="flex justify-between"><h3 className="text-sm font-semibold">Action queue</h3><span className="text-xs text-text-muted-v4">Health {data.portfolio.score}/100</span></div>
              {pendingTransfers ? <button type="button" onClick={() => onView('transfers')} className="mt-2 block text-sm text-signal">{pendingTransfers} transfers waiting for review</button> : null}
              {data.portfolio.actions.length === 0 ? <p className="mt-2 text-sm text-text-muted-v4">Nothing needs attention.</p> : (
                <ul className="mt-2 divide-y divide-hairline">
                  {data.portfolio.actions.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span className="min-w-0 truncate"><span className={a.severity === 'critical' ? 'text-red-500' : a.severity === 'warning' ? 'text-amber-500' : ''}>{a.title}</span> · {a.domain}</span>
                      <button type="button" className={small} onClick={() => open(a.serviceId)}>Open</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className={card}>
              <h3 className="text-sm font-semibold">Registrar sync</h3>
              <p className="mt-2 text-sm text-text-secondary-v4">{lastRun ? `Last run ${time(lastRun.startedAt)}: ${lastRun.checked} checked, ${lastRun.changed} changed, ${lastRun.failed} failed.` : 'No sync has run yet.'}</p>
              <p className="mt-1 text-xs text-text-muted-v4">{data.analytics.sync.fresh} fresh · {data.analytics.sync.stale} stale · {data.analytics.sync.never} never synced</p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy || !data.registrar.live} className={primaryCls} onClick={() => void op('sync-run')}>{busy ? 'Working' : 'Sync now'}</button>
                <button type="button" className={secondaryCls} onClick={() => onView('sync')}>Sync settings</button>
              </div>
              {data.watchlist.length ? (
                <div className="mt-4 border-t border-hairline pt-3">
                  <h4 className="text-xs font-semibold">Most watched domains</h4>
                  {data.watchlist.slice(0, 5).map((w) => <p key={`${w.domain}${w.status}`} className="mt-1 flex justify-between text-xs"><span>{w.domain}</span><span className="text-text-muted-v4">{w.watchers} · {w.status}</span></p>)}
                </div>
              ) : null}
            </section>
          </div>
          <DomainAnalyticsView data={data.analytics} onFilter={(kind, value) => { setStatus(kind === 'status' ? value : ''); setQ(kind === 'tld' ? value : ''); setSelectedId(null); onView('domains'); }} />
        </>
      ) : null}

      {view === 'domains' && selected ? (
        <DomainDetail key={selected.id} d={selected} busy={busy} onBack={() => setSelectedId(null)} onChanged={() => void load()} run={run} op={op} />
      ) : null}

      {view === 'domains' && !selected ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input aria-label="Search domains" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search domain, customer, or nameserver" className={`${fieldCls} flex-1 min-w-[220px]`} />
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${fieldCls} !w-auto`}>
              <option value="">All statuses</option>
              {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              <option value="frozen">Paused by staff</option>
            </select>
            <button type="button" className={secondaryCls} onClick={() => downloadText('admin-domains.csv', toCsv([['Domain', 'Customer', 'Status', 'Expires', 'Locked', 'Privacy', 'Nameservers', 'Renewal INR', 'Cost INR', 'Last sync'], ...visible.map((d) => [d.domain, d.email, d.lifecycle, d.expires, d.locked, d.privacy, d.nameservers.join(' '), d.renewalPaise / 100, d.costPaise / 100, d.checkedAt])]), 'text/csv')}>Export</button>
          </div>
          {picked.length ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-signal/40 bg-signal/5 p-3 text-sm">
              <span>{picked.length} selected</span>
              <select aria-label="Bulk action" value={bulk} onChange={(e) => setBulk(e.target.value)} className={`${fieldCls} !w-auto`}>{BULK.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              {bulk === 'nameservers' ? <input aria-label="Nameservers" value={bulkNs} onChange={(e) => setBulkNs(e.target.value)} placeholder="ns1.example.net, ns2.example.net" className={`${fieldCls} flex-1 min-w-[200px]`} /> : null}
              <button type="button" disabled={busy} className={primaryCls} onClick={async () => {
                if (!window.confirm(`Apply "${BULK.find(([k]) => k === bulk)?.[1]}" to ${picked.length} domains?`)) return;
                const b = await op('bulk', { operation: bulk, serviceIds: picked, nameservers: bulkNs.split(/[\s,]+/).filter(Boolean) });
                if (b) { setResults((b.results || []).filter((r: { ok: boolean }) => !r.ok)); setPicked([]); }
              }}>Apply</button>
              <button type="button" className="text-xs" onClick={() => setPicked([])}>Clear</button>
            </div>
          ) : null}
          {results.map((r) => <p key={r.serviceId} className="text-xs text-red-500">{data.domains.find((d) => d.id === r.serviceId)?.domain}: {r.message}</p>)}
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-sm">
              <thead className="bg-ink-surface text-xs text-text-muted-v4">
                <tr>
                  <th className="w-8 px-3 py-2"><input type="checkbox" aria-label="Select all" checked={picked.length > 0 && visible.slice(0, 25).every((d) => picked.includes(d.id))} onChange={(e) => setPicked(e.target.checked ? visible.slice(0, 25).map((d) => d.id) : [])} /></th>
                  {['Domain', 'Customer', 'Status', 'Expires', 'Security', 'Renewal', 'Synced'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {visible.map((d) => {
                  const days = daysUntil(d.expires);
                  return (
                    <tr key={d.id} className="hover:bg-ink-surface">
                      <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${d.domain}`} checked={picked.includes(d.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.id].slice(0, 25) : p.filter((x) => x !== d.id)))} /></td>
                      <td className="px-3 py-2"><button type="button" onClick={() => setSelectedId(d.id)} className="font-medium hover:text-signal">{d.domain || 'Unnamed'}</button>{d.frozen ? <span className="ml-2 text-[10px] text-amber-500">Paused</span> : null}</td>
                      <td className="px-3 py-2 text-xs text-text-secondary-v4">{d.email || d.userId.slice(0, 8)}</td>
                      <td className={`px-3 py-2 text-xs ${STATUS[d.lifecycle][1]}`}>{STATUS[d.lifecycle][0]}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs">{date(d.expires)}{days != null ? <span className="block text-text-muted-v4">{days}d</span> : null}</td>
                      <td className="px-3 py-2 text-xs text-text-secondary-v4">{d.locked == null ? '—' : d.locked ? 'Locked' : 'Unlocked'}{d.privacy ? ' · Private' : ''}</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap">{d.renewalPaise ? formatPaise(d.renewalPaise) : '—'}<span className="block text-text-muted-v4">{d.autoRenew == null ? '' : d.autoRenew ? 'Auto' : 'Manual'}</span></td>
                      <td className="px-3 py-2 text-xs text-text-muted-v4">{date(d.checkedAt)}</td>
                    </tr>
                  );
                })}
                {!visible.length ? <tr><td colSpan={8} className="p-6 text-center text-text-muted-v4">No domains match.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {view === 'transfers' ? (
        <section className={`${card} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-muted-v4">Submitting a transfer charges the NameSilo account. Authorization codes are never shown.</p>
            <select aria-label="Transfer status" value={transferStatus} onChange={(e) => setTransferStatus(e.target.value)} className={`${fieldCls} !w-auto`}>
              <option value="">All</option>
              {['pending', 'failed', 'awaiting_payment', 'completed', 'rejected', 'cancelled'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
          </div>
          {data.transfers.filter((t) => !transferStatus || t.status === transferStatus).map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{t.domain} <span className="text-xs text-text-muted-v4">{t.status.replace('_', ' ')}{t.service_id ? ' · paid' : ''}</span></p>
                <p className="text-xs text-text-muted-v4">{t.email} · {time(t.created_at)}{t.response_detail ? ` · ${t.response_detail}` : ''}</p>
              </div>
              <div className="flex gap-2">
                {t.service_id ? <button type="button" className={small} onClick={() => open(t.service_id!)}>Domain</button> : null}
                {t.status === 'pending' || t.status === 'failed' ? <button type="button" disabled={busy} className="v4-btn-primary px-2.5 py-1 text-xs" onClick={() => { if (window.confirm(`Submit the transfer of ${t.domain} to NameSilo?`)) void run('execute-domain-transfer', { operationId: t.id }); }}>Submit</button> : null}
                {['pending', 'failed', 'awaiting_payment'].includes(t.status) ? <button type="button" disabled={busy} className={small} onClick={() => { const reason = window.prompt('Reason shown to the customer'); if (reason?.trim()) void op('reject-transfer', { operationId: t.id, reason }); }}>Reject</button> : null}
              </div>
            </div>
          ))}
          {!data.transfers.length ? <p className="text-sm text-text-muted-v4">No transfer requests.</p> : null}
        </section>
      ) : null}

      {view === 'customers' ? (
        <div className="overflow-x-auto rounded-2xl border border-hairline">
          <table className="w-full text-sm">
            <thead className="bg-ink-surface text-xs text-text-muted-v4"><tr>{['Customer', 'Domains', 'Needs attention', 'Annual renewal', 'Policy', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">
              {data.customers.map((c) => (
                <tr key={c.userId}>
                  <td className="px-3 py-2">{c.email || c.userId}</td><td className="px-3 py-2">{c.domains}</td>
                  <td className={`px-3 py-2 ${c.attention ? 'text-amber-500' : ''}`}>{c.attention}</td><td className="px-3 py-2">{formatPaise(c.renewalPaise)}</td>
                  <td className="px-3 py-2 text-xs">{c.policy || 'Standard'}</td>
                  <td className="px-3 py-2 text-right"><button type="button" className={small} onClick={() => { setQ(c.email); setStatus(''); setSelectedId(null); onView('domains'); }}>View domains</button></td>
                </tr>
              ))}
              {!data.customers.length ? <tr><td colSpan={6} className="p-6 text-center text-text-muted-v4">No domain customers yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {view === 'sync' && sync ? (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <form className={`${card} h-fit space-y-3`} onSubmit={(e) => { e.preventDefault(); void op('sync-settings', { settings: sync }); }}>
            <h3 className="text-sm font-semibold">Scheduled sync</h3>
            {([['enabled', 'Run scheduled sync'], ['notifyDrift', 'Notify customers of registrar changes'], ['refreshWatchlist', 'Refresh watchlists and alert on availability'], ['syncCosts', 'Sync registrar costs daily']] as const).map(([k, l]) => (
              <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={sync[k]} onChange={(e) => setSync({ ...sync, [k]: e.target.checked })} />{l}</label>
            ))}
            {([['batchSize', 'Domains per run'], ['staleHours', 'Resync after (hours)'], ['lowBalanceUsd', 'Low balance alert (USD)']] as const).map(([k, l]) => (
              <label key={k} className="block text-xs text-text-muted-v4">{l}<input type="number" min={0} value={sync[k]} onChange={(e) => setSync({ ...sync, [k]: Number(e.target.value) })} className={`${fieldCls} mt-1`} /></label>
            ))}
            <button type="submit" disabled={busy} className={primaryCls}>Save settings</button>
            <p className="text-[11px] text-text-muted-v4">Runs every 2 hours once scripts/cron-setup.sh is installed on the host. Sync only reads from the registrar.</p>
          </form>
          <div className="min-w-0 space-y-4">
            <section className={`${card} space-y-3`}>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || !data.registrar.live} className={primaryCls} onClick={() => void op('sync-run')}>Sync stale domains</button>
                <button type="button" disabled={busy || !data.registrar.live} className={secondaryCls} onClick={() => void op('sync-run', { force: true })}>Force sync</button>
                <button type="button" disabled={busy || !data.registrar.live} className={secondaryCls} onClick={async () => { const r = await op('reconcile', {}, false); if (r) setRecon(r); }}>Compare with registrar</button>
              </div>
              {recon ? (
                <div className="space-y-2 text-sm">
                  <p>{recon.remoteCount} domains at the registrar · {recon.localCount} in VaultHost</p>
                  {([['Only at registrar', recon.unlinked.map((u) => ({ key: u.domain, text: `${u.domain} · expires ${u.expires || '—'}` }))],
                    ['Missing at registrar', recon.missing.map((m) => ({ key: m.id, text: m.domain, id: m.id }))],
                    ['Expiry mismatch', recon.expiryMismatch.map((m) => ({ key: m.id, text: `${m.domain}: ${m.local} here, ${m.remote} at registrar`, id: m.id }))]] as Array<[string, Array<{ key: string; text: string; id?: string }>]>).map(([title, rows]) => (
                    <div key={title}>
                      <p className="text-xs font-semibold">{title} ({rows.length})</p>
                      {rows.slice(0, 20).map((r) => <p key={r.key} className="text-xs text-text-secondary-v4">{r.id ? <button type="button" className="hover:text-signal" onClick={() => open(r.id!)}>{r.text}</button> : r.text}</p>)}
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
            <section className={card}>
              <h3 className="text-sm font-semibold">Recent runs</h3>
              {!data.runs.length ? <p className="mt-2 text-sm text-text-muted-v4">No runs yet.</p> : data.runs.map((r) => (
                <details key={r.id} className="border-b border-hairline py-2 text-sm">
                  <summary className="cursor-pointer">{time(r.startedAt)} · {r.trigger} · <span className={r.status === 'completed' ? 'text-emerald-500' : r.status === 'failed' ? 'text-red-500' : 'text-amber-500'}>{r.status}</span> · {r.checked} checked, {r.changed} changed, {r.failed} failed</summary>
                  <div className="mt-1 space-y-0.5 pl-4 text-xs text-text-muted-v4">
                    {r.summary.balanceUsd != null ? <p>Balance ${r.summary.balanceUsd}</p> : null}
                    {r.summary.watchlist ? <p>Watchlist: {r.summary.watchlist.checked} checked, {r.summary.watchlist.opened} newly available</p> : null}
                    {r.summary.costs ? <p>{r.summary.costs}</p> : null}
                    {r.summary.error ? <p className="text-red-500">{r.summary.error}</p> : null}
                    {r.summary.failures?.map((f) => <p key={f.domain} className="text-red-500">{f.domain}: {f.error}</p>)}
                  </div>
                </details>
              ))}
            </section>
          </div>
        </div>
      ) : null}

      {view === 'api' ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <ApiUsageSummary usage={data.api} />
          <section className={`${card} space-y-2`}>
            <h3 className="text-sm font-semibold">Active customer API keys</h3>
            {!data.keys.length ? <p className="text-sm text-text-muted-v4">No domain API keys.</p> : data.keys.map((k) => (
              <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2 text-sm">
                <div className="min-w-0"><p>{k.name} <span className="font-mono text-xs text-text-muted-v4">{k.prefix}…</span></p><p className="text-xs text-text-muted-v4">{k.email} · {k.scopes.join(', ')} · last used {date(k.lastUsedAt)}</p></div>
                <button type="button" disabled={busy} className={small} onClick={() => { if (window.confirm(`Revoke ${k.name}?`)) void op('revoke-key', { keyId: k.id }); }}>Revoke</button>
              </div>
            ))}
          </section>
        </div>
      ) : null}

      {view === 'activity' ? (() => {
        const ops = data.operations.filter((o) => (!opStatus || o.status === opStatus) && (!opQuery || `${o.domain} ${operationLabel(o.operation)} ${o.actor} ${o.response_detail || ''}`.toLowerCase().includes(opQuery.toLowerCase())));
        return (
          <section className={`${card} space-y-3`}>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Search activity" value={opQuery} onChange={(e) => setOpQuery(e.target.value)} placeholder="Search activity" className={`${fieldCls} flex-1 min-w-[200px]`} />
              <select aria-label="Result" value={opStatus} onChange={(e) => setOpStatus(e.target.value)} className={`${fieldCls} !w-auto`}><option value="">All results</option><option value="completed">Completed</option><option value="failed">Failed</option></select>
              <button type="button" className={secondaryCls} onClick={() => downloadText('domain-operations.csv', toCsv([['Time', 'Domain', 'Operation', 'Status', 'Actor', 'Detail'], ...ops.map((o) => [o.created_at, o.domain, o.operation, o.status, o.actor, o.response_detail])]), 'text/csv')}>Export</button>
            </div>
            <OpList ops={ops} />
          </section>
        );
      })() : null}
    </div>
  );
}

function DomainDetail({ d, busy, onBack, onChanged, run, op }: {
  d: Domain; busy: boolean; onBack: () => void; onChanged: () => void;
  run: (action: string, payload: Record<string, unknown>) => Promise<unknown>;
  op: (name: string, payload?: Record<string, unknown>) => Promise<unknown>;
}) {
  const [ops, setOps] = useState<Op[]>([]);
  const [ctl, setCtl] = useState({ frozen: d.frozen, freezeReason: d.freezeReason, note: d.staffNote });
  const [years, setYears] = useState(1);
  const loadOps = useCallback(() => { void call('domain-console', { op: 'detail', serviceId: d.id }).then((b) => setOps(b.operations || [])).catch(() => setOps([])); }, [d.id]);
  useEffect(() => { loadOps(); }, [loadOps, d.checkedAt, d.frozen]);
  const canRegister = !d.registrarStatus || ['failed', 'staff', 'pending'].includes(d.registrarStatus);

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-text-secondary-v4"><ArrowLeft className="h-4 w-4" /> All domains</button>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <section className={`${card} space-y-4`}>
          <div>
            <h2 className="text-lg font-semibold break-all">{d.domain} <span className={`ml-1 text-xs font-medium ${STATUS[d.lifecycle][1]}`}>{STATUS[d.lifecycle][0]}</span></h2>
            <p className="text-xs text-text-muted-v4">{d.email} · {d.message || d.lifecycleLabel}</p>
          </div>
          {canRegister ? <button type="button" disabled={busy} className={primaryCls} onClick={() => { if (window.confirm(`Register ${d.domain} at NameSilo now? This charges the registrar account.`)) void run('register-domain', { serviceId: d.id }); }}>Register at NameSilo</button> : null}
          {d.registrarStatus === 'renew_failed' ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/40 p-3 text-sm">
              <span>Retry the failed renewal for</span>
              <select aria-label="Years" value={years} onChange={(e) => setYears(Number(e.target.value))} className={`${fieldCls} !w-auto`}>{Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y}y</option>)}</select>
              <button type="button" disabled={busy} className={primaryCls} onClick={() => { if (window.confirm(`Renew ${d.domain} for ${years} year(s) at NameSilo?`)) void op('retry-renewal', { serviceId: d.id, years }); }}>Retry renewal</button>
            </div>
          ) : null}
          <DomainControls serviceId={d.id} domain={d.domain} transport={staffTransport} nameservers={d.nameservers} locked={d.locked} privacy={d.privacy}
            registered={d.registrarStatus === 'registered'} forwardUrl={d.forwardUrl} privacySupported={d.privacySupported}
            transferring={d.registrarStatus === 'transfer_pending'} onDone={() => { onChanged(); loadOps(); }} />
        </section>
        <aside className="min-w-0 space-y-4">
          <section className={`${card} space-y-1.5 text-sm`}>
            {([['Expires', date(d.expires)], ['Issued', date(d.issuedAt)], ['Billing renewal', date(d.renewalDate)], ['Last synced', time(d.checkedAt)], ['Renewal price', formatPaise(d.renewalPaise)], ['Registrar cost', d.costPaise ? formatPaise(d.costPaise) : '—']] as const).map(([k, v]) => (
              <p key={k} className="flex justify-between gap-2"><span className="text-text-muted-v4">{k}</span><span>{v}</span></p>
            ))}
            {d.autoRenew != null ? <label className="flex items-center gap-2 pt-1"><input type="checkbox" disabled={busy} checked={d.autoRenew} onChange={(e) => void op('bulk', { operation: e.target.checked ? 'auto-renew-on' : 'auto-renew-off', serviceIds: [d.id] })} />Renewal billing</label> : null}
            <a className="block pt-1 text-xs text-signal" href={`/admin/services/?q=${encodeURIComponent(d.domain || d.id)}`}>Open service desk</a>
          </section>
          <form className={`${card} space-y-2`} onSubmit={(e) => { e.preventDefault(); void op('staff-control', { serviceId: d.id, ...ctl }); }}>
            <h3 className="text-sm font-semibold">Staff controls</h3>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ctl.frozen} onChange={(e) => setCtl({ ...ctl, frozen: e.target.checked })} />Pause customer changes</label>
            {ctl.frozen ? <input aria-label="Reason" required value={ctl.freezeReason} onChange={(e) => setCtl({ ...ctl, freezeReason: e.target.value })} placeholder="Reason shown to customer" className={fieldCls} /> : null}
            <textarea aria-label="Internal note" rows={3} value={ctl.note} onChange={(e) => setCtl({ ...ctl, note: e.target.value })} placeholder="Internal note" className={fieldCls} />
            <button type="submit" disabled={busy} className={secondaryCls}>Save</button>
          </form>
          <section className={card}><h3 className="text-sm font-semibold">History</h3><OpList ops={ops.slice(0, 15)} /></section>
        </aside>
      </div>
    </div>
  );
}
