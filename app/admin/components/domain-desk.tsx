'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Link2, Loader2, RefreshCw } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, BulkBar, DeskPager, DeskToolbar, RecordTags, btn, btnPrimary, ctl as ctlCls, metaFacet, useAutoDesk, useDesk, useRecordMeta } from './desk-kit';
import { RecordOps } from './record-ops';
import {
  DomainApiCalls, DomainBilling, DomainLifecycleControls, DomainLog, DomainQuoteTool, DomainSales, LinkDomainForm, Margin,
  type DomainDetailData, type ExtensionRow, type StaffOp,
} from './domain-manage';
import { DomainAnalyticsView } from '@/components/domains/domain-analytics';
import { fieldCls, primaryCls, secondaryCls, type DomainTransport } from '@/components/domains/domain-advanced';
import { ApiUsageSummary, type DomainApiUsageView } from '@/components/domains/domain-console-sections';
import { DomainControls } from '@/components/domains/domain-controls';
import { EMPTY_FILTERS, toTime } from '@/lib/admin/deskFilters';
import { operationLabel, type DomainAnalytics } from '@/lib/domains/analytics';
import { daysUntil } from '@/lib/domains/catalog';
import { bpsLabel, type DomainSale, type sumSales } from '@/lib/domains/economics';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';
import type { PortfolioReport } from '@/lib/domains/portfolio';
import { formatPaise } from '@/lib/i18n/format';

type Domain = {
  id: string; userId: string; email: string; domain: string; status: string; lifecycle: DomainLifecycle; lifecycleLabel: string;
  registrarStatus: string | null; message: string; createdAt: string | null; issuedAt: string | null; renewalDate: string | null; expires: string | null;
  locked: boolean | null; privacy: boolean | null; privacySupported: boolean; nameservers: string[]; forwardUrl: string | null;
  checkedAt: string | null; autoRenew: boolean | null; renewalPaise: number; costPaise: number; frozen: boolean; freezeReason: string; staffNote: string;
  tld: string; category: string; listRenewalPaise: number; discountBps: number; discountReasons: string[];
  paidPaise: number; paidCostPaise: number; paidProfitPaise: number; paidOrders: number; lastPaidPaise: number; lastPaidYears: number;
  lastPaidAt: string | null; lastKind: string; tags: string[]; registeredAt: string | null; provider: string; environment: string; verificationRequired: boolean;
};
type Op = StaffOp;
type SyncSettings = { enabled: boolean; batchSize: number; staleHours: number; notifyDrift: boolean; refreshWatchlist: boolean; syncCosts: boolean; lowBalanceUsd: number };
type Run = { id: string; trigger: string; status: string; checked: number; changed: number; failed: number; startedAt: string; summary: { balanceUsd?: number; lowBalance?: boolean; error?: string; failures?: Array<{ domain: string; error: string }>; watchlist?: { checked: number; opened: number } | null; costs?: string } };
type Customer = { userId: string; email: string; domains: number; renewalPaise: number; costPaise: number; paidPaise: number; attention: number; frozen: number; nextExpiry: string | null; since: string | null; policy: string; discountBps: number; restricted: boolean };
type ApiKey = { id: string; email: string; name: string; prefix: string; scopes: string[]; createdAt: string | null; lastUsedAt: string | null; expiresAt: string | null; calls: number };
type Console = {
  domains: Domain[]; analytics: DomainAnalytics; portfolio: PortfolioReport;
  economics: { costedDomains: number; revenuePaise: number; costPaise: number; renewalBookPaise: number; sales: ReturnType<typeof sumSales> };
  extensions: ExtensionRow[]; sales: DomainSale[];
  customers: Customer[];
  operations: Op[]; transfers: Op[]; registrar: { live: boolean; message: string; sandbox: boolean };
  syncSettings: SyncSettings; runs: Run[]; api: DomainApiUsageView;
  keys: ApiKey[];
  watchlist: Array<{ domain: string; status: string; watchers: number }>;
};
type Recon = { remoteCount: number; localCount: number; unlinked: Array<{ domain: string; expires: string }>; missing: Array<{ id: string; domain: string }>; expiryMismatch: Array<{ id: string; domain: string; local: string; remote: string }> };

export type DomainDeskView = 'overview' | 'domains' | 'sales' | 'quote' | 'transfers' | 'customers' | 'sync' | 'api' | 'activity';

const card = 'rounded-2xl border border-hairline p-4 min-w-0';
const small = 'v4-btn-secondary px-2.5 py-1 text-xs disabled:opacity-50';
const STATUS: Record<DomainLifecycle, [string, string]> = {
  active: ['Active', 'text-emerald-500'], expiring_soon: ['Expiring', 'text-amber-500'], expired: ['Expired', 'text-red-500'],
  renew_failed: ['Renewal failed', 'text-red-500'], pending_registration: ['Registering', 'text-sky-500'],
  transfer_pending: ['Transferring', 'text-sky-500'], unconfirmed: ['Unconfirmed', 'text-text-muted-v4'],
};
const ATTENTION: DomainLifecycle[] = ['expired', 'renew_failed', 'expiring_soon', 'pending_registration'];
const CONTROL = new Set(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code', 'privacy-on', 'privacy-off']);
const BULK: Array<[string, string]> = [
  ['sync', 'Sync'], ['lock', 'Lock'], ['unlock', 'Unlock'], ['privacy-on', 'Privacy on'], ['privacy-off', 'Privacy off'], ['nameservers', 'Set nameservers'],
  ['auto-renew-on', 'Renewal billing on'], ['auto-renew-off', 'Renewal billing off'], ['register', 'Retry registration'],
  ['remind', 'Send renewal reminder'], ['freeze', 'Pause customer changes'], ['unfreeze', 'Resume customer changes'],
];

const date = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleDateString('en-IN') : '—');
const time = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleString('en-IN') : '—');
const marginOf = (sell: number, cost: number) => (cost > 0 && sell > 0 ? Math.round(((sell - cost) / sell) * 10000) : null);
const yesNo = (yes: string, no: string) => [{ value: 'yes', label: yes }, { value: 'no', label: no }];
const flag = (v: boolean | null | undefined) => (v == null ? 'unknown' : v ? 'yes' : 'no');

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

function Stat({ label, value, hint, tone = '', onClick }: { label: string; value: string | number; hint?: string; tone?: string; onClick?: () => void }) {
  const body = (
    <>
      <p className="text-xs text-text-muted-v4">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tone}`}>{value}</p>
      {hint ? <p className="text-[11px] text-text-muted-v4">{hint}</p> : null}
    </>
  );
  return onClick ? <button type="button" onClick={onClick} className={`${card} text-left hover:border-signal/50`}>{body}</button> : <div className={card}>{body}</div>;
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

const NONE: never[] = [];

export function DomainDesk({ showToast, view, onView }: { showToast: (t: 'success' | 'error', m: string) => void; view: DomainDeskView; onView: (v: DomainDeskView) => void }) {
  const [data, setData] = useState<Console | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState('sync');
  const [bulkNs, setBulkNs] = useState('');
  const [bulkReason, setBulkReason] = useState('');
  const [results, setResults] = useState<Array<{ serviceId: string; ok: boolean; message: string }>>([]);
  const [balance, setBalance] = useState('');
  const [recon, setRecon] = useState<Recon | null>(null);
  const [sync, setSync] = useState<SyncSettings | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [tq, setTq] = useState('');
  const [transferStatus, setTransferStatus] = useState('all');
  const [transferInfo, setTransferInfo] = useState<Record<string, string>>({});
  const [cq, setCq] = useState('');
  const meta = useRecordMeta('service');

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
    const params = new URLSearchParams(window.location.search);
    const initial = params.get('q');
    if (initial) { setQ(initial); onView('domains'); }
    const id = params.get('domain');
    if (id) { setSelectedId(id); onView('domains'); }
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

  const all = data?.domains || (NONE as Domain[]);
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((d) => (status === 'all' || (status === 'frozen' ? d.frozen : status === 'attention' ? ATTENTION.includes(d.lifecycle) : d.lifecycle === status))
      && (!needle || `${d.domain} ${d.email} ${d.nameservers.join(' ')} ${d.staffNote} ${(d.tags || []).join(' ')} ${d.id}`.toLowerCase().includes(needle)));
  }, [all, q, status]);

  const desk = useDesk(visible, {
    desk: 'domains', source: all,
    date: (d) => d.issuedAt || d.createdAt, dateLabel: 'Issued',
    amount: (d) => d.renewalPaise / 100, amountLabel: 'Renewal value',
    facets: [
      { key: 'tld', label: 'Extension', value: (d) => d.tld },
      { key: 'category', label: 'Category', value: (d) => d.category },
      { key: 'expiry', label: 'Expires within', value: () => '', options: [['0', 'Already expired'], ['7', '7 days'], ['30', '30 days'], ['60', '60 days'], ['90', '90 days'], ['365', '1 year']].map(([value, label]) => ({ value, label })),
        match: (d, v) => { const n = daysUntil(d.expires); return n != null && (v === '0' ? n < 0 : n >= 0 && n <= Number(v)); } },
      { key: 'auto', label: 'Renewal billing', value: (d) => flag(d.autoRenew), options: [...yesNo('On', 'Off'), { value: 'unknown', label: 'Not set up' }] },
      { key: 'lock', label: 'Transfer lock', value: (d) => flag(d.locked), options: [...yesNo('Locked', 'Unlocked'), { value: 'unknown', label: 'Unknown' }] },
      { key: 'privacy', label: 'Privacy', value: (d) => flag(d.privacy), options: [...yesNo('On', 'Off'), { value: 'unknown', label: 'Unknown' }] },
      { key: 'sync', label: 'Sync state', value: (d) => (!d.checkedAt ? 'never' : Date.now() - toTime(d.checkedAt) > (data?.syncSettings.staleHours || 24) * 3_600_000 ? 'stale' : 'fresh') },
      { key: 'margin', label: 'Pricing', value: () => '', options: [{ value: 'low', label: 'Margin under 15%' }, { value: 'nocost', label: 'Cost unknown' }, { value: 'discount', label: 'Discounted' }, { value: 'unpaid', label: 'No paid order' }],
        match: (d, v) => (v === 'low' ? (marginOf(d.renewalPaise, d.costPaise) ?? 1e9) < 1500 : v === 'nocost' ? !d.costPaise : v === 'discount' ? d.renewalPaise < d.listRenewalPaise : !d.paidOrders) },
      { key: 'ns', label: 'Nameserver host', value: (d) => (d.nameservers[0] || '').split('.').slice(-2).join('.') },
      { key: 'provider', label: 'Registrar', value: (d) => d.provider },
      { key: 'extra', label: 'Other', value: () => '', options: [{ value: 'forward', label: 'Forwarding on' }, { value: 'verify', label: 'Verification required' }, { value: 'note', label: 'Has staff note' }],
        match: (d, v) => (v === 'forward' ? Boolean(d.forwardUrl) : v === 'verify' ? d.verificationRequired : Boolean(d.staffNote)) },
      metaFacet<Domain>(meta, (d) => d.id),
    ],
    sorts: [
      { key: 'expiry', label: 'Expiry', value: (d) => toTime(d.expires), dir: 'asc' },
      { key: 'name', label: 'Domain', value: (d) => d.domain, dir: 'asc' },
      { key: 'customer', label: 'Customer', value: (d) => d.email, dir: 'asc' },
      { key: 'issued', label: 'Issued', value: (d) => toTime(d.issuedAt) },
      { key: 'renewal', label: 'Renewal price', value: (d) => d.renewalPaise },
      { key: 'paid', label: 'Lifetime revenue', value: (d) => d.paidPaise },
      { key: 'margin', label: 'Margin', value: (d) => marginOf(d.renewalPaise, d.costPaise), dir: 'asc' },
      { key: 'synced', label: 'Last sync', value: (d) => toTime(d.checkedAt), dir: 'asc' },
    ],
    columns: [
      { label: 'Domain', value: (d) => d.domain }, { label: 'Customer', value: (d) => d.email }, { label: 'Status', value: (d) => d.lifecycle },
      { label: 'Issued', value: (d) => d.issuedAt }, { label: 'Expires', value: (d) => d.expires }, { label: 'Locked', value: (d) => d.locked },
      { label: 'Privacy', value: (d) => d.privacy }, { label: 'Renewal billing', value: (d) => d.autoRenew }, { label: 'Nameservers', value: (d) => d.nameservers.join(' ') },
      { label: 'List renewal INR', value: (d) => d.listRenewalPaise / 100 }, { label: 'Renewal INR', value: (d) => d.renewalPaise / 100 },
      { label: 'Cost INR', value: (d) => d.costPaise / 100 }, { label: 'Lifetime revenue INR', value: (d) => d.paidPaise / 100 },
      { label: 'Last sync', value: (d) => d.checkedAt }, { label: 'Staff note', value: (d) => d.staffNote },
    ],
  });

  const transfers = (data?.transfers || (NONE as Op[])).filter((t) => (transferStatus === 'all' || t.status === transferStatus) && (!tq || `${t.domain} ${t.email} ${t.response_detail || ''}`.toLowerCase().includes(tq.toLowerCase())));
  const tDesk = useDesk(transfers, {
    desk: 'domain-transfers', local: true, source: data?.transfers,
    date: (t) => t.created_at, dateLabel: 'Requested',
    facets: [
      { key: 'tld', label: 'Extension', value: (t) => `.${t.domain.split('.').slice(1).join('.')}` },
      { key: 'paid', label: 'Payment', value: (t) => (t.service_id ? 'yes' : 'no'), options: yesNo('Paid', 'Unpaid') },
    ],
    sorts: [{ key: 'date', label: 'Requested', value: (t) => toTime(t.created_at) }, { key: 'name', label: 'Domain', value: (t) => t.domain, dir: 'asc' }],
    columns: [{ label: 'Domain', value: (t) => t.domain }, { label: 'Customer', value: (t) => t.email }, { label: 'Status', value: (t) => t.status }, { label: 'Requested', value: (t) => t.created_at }, { label: 'Detail', value: (t) => t.response_detail }],
  });

  const customers = (data?.customers || (NONE as Customer[])).filter((c) => !cq || `${c.email} ${c.policy}`.toLowerCase().includes(cq.toLowerCase()));
  const cDesk = useDesk(customers, {
    desk: 'domain-customers', local: true, source: data?.customers,
    date: (c) => c.since, dateLabel: 'Customer since',
    amount: (c) => c.renewalPaise / 100, amountLabel: 'Renewal value',
    facets: [
      { key: 'policy', label: 'Policy', value: (c) => c.policy || 'Standard' },
      { key: 'state', label: 'Show', value: () => '', options: [{ value: 'attention', label: 'Needs attention' }, { value: 'frozen', label: 'Has paused domains' }, { value: 'restricted', label: 'Restricted' }, { value: 'multi', label: '5+ domains' }],
        match: (c, v) => (v === 'attention' ? c.attention > 0 : v === 'frozen' ? c.frozen > 0 : v === 'restricted' ? c.restricted : c.domains >= 5) },
    ],
    sorts: [
      { key: 'domains', label: 'Domains', value: (c) => c.domains }, { key: 'renewal', label: 'Renewal value', value: (c) => c.renewalPaise },
      { key: 'paid', label: 'Lifetime revenue', value: (c) => c.paidPaise }, { key: 'expiry', label: 'Next expiry', value: (c) => toTime(c.nextExpiry), dir: 'asc' },
    ],
    columns: [
      { label: 'Customer', value: (c) => c.email }, { label: 'Domains', value: (c) => c.domains }, { label: 'Needs attention', value: (c) => c.attention },
      { label: 'Renewal INR', value: (c) => c.renewalPaise / 100 }, { label: 'Cost INR', value: (c) => c.costPaise / 100 }, { label: 'Lifetime revenue INR', value: (c) => c.paidPaise / 100 },
      { label: 'Next expiry', value: (c) => c.nextExpiry }, { label: 'Policy', value: (c) => c.policy || 'Standard' },
    ],
  });

  const keyDesk = useAutoDesk(data?.keys || (NONE as ApiKey[]), 'domain-keys', { local: true, search: true });
  const runDesk = useAutoDesk(data?.runs || (NONE as Run[]), 'domain-sync-runs', { local: true, search: true });

  if (!data) return error ? <div className="text-sm text-red-500">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div> : <Loader2 className="h-5 w-5 animate-spin" />;
  const selected = data.domains.find((d) => d.id === selectedId) || null;
  const open = (id: string) => { setSelectedId(id); onView('domains'); };
  const showList = (patch: { q?: string; status?: string; facets?: Record<string, string> }) => {
    setQ(patch.q || ''); setStatus(patch.status || 'all'); setSelectedId(null);
    desk.setFilters({ ...EMPTY_FILTERS, facets: patch.facets || {} });
    onView('domains');
  };
  const count = (...states: DomainLifecycle[]) => data.domains.filter((d) => states.includes(d.lifecycle)).length;
  const pendingTransfers = data.transfers.filter((t) => t.status === 'pending' || t.status === 'failed').length;
  const lastRun = data.runs[0];
  const lastBalance = data.runs.find((r) => r.summary.balanceUsd != null)?.summary;
  const sales = data.sales || [];
  const extensions = data.extensions || [];
  const lifetime = data.economics.sales;
  const uncosted = extensions.filter((e) => e.row.enabled && !e.register.cost).length;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${data.registrar.live ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        {data.registrar.message}
        {balance || lastBalance ? <span className={lastBalance?.lowBalance && !balance ? 'text-red-500' : 'text-text-muted-v4'}>· Balance ${balance || lastBalance?.balanceUsd}</span> : null}
      </span>
      <span className="flex flex-wrap gap-2">
        {data.registrar.live ? <button type="button" disabled={busy} className={small} onClick={async () => { const b = await op('balance', {}, false); if (b) setBalance(b.balance); }}>Check balance</button> : null}
        {data.registrar.live ? <button type="button" className={`${small} inline-flex items-center gap-1`} onClick={() => setLinking('')}><Link2 className="h-3 w-3" /> Link domain</button> : null}
        <button type="button" className={`${small} inline-flex items-center gap-1`} onClick={() => void load()}><RefreshCw className="h-3 w-3" /> Refresh</button>
      </span>
    </div>
  );

  return (
    <div className="space-y-4">
      {header}
      {linking !== null ? (
        <LinkDomainForm key={linking} initial={linking} busy={busy} onClose={() => setLinking(null)} onLink={async (v) => {
          const b = await op('import-domain', v);
          if (b) { setLinking(null); setRecon(null); if (b.serviceId) open(b.serviceId); }
        }} />
      ) : null}

      {view === 'overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Domains" value={data.domains.length} hint={`${data.customers.length} customers`} onClick={() => showList({})} />
            <Stat label="Needs attention" value={count(...ATTENTION)} hint={`${count('renew_failed')} failed renewals · ${count('pending_registration')} registering`} tone="text-amber-500" onClick={() => showList({ status: 'attention' })} />
            <Stat label="Annual renewal value" value={formatPaise(data.portfolio.annualRenewalPaise)} hint={`${formatPaise(data.portfolio.dueNext90Paise)} due in 90 days`} onClick={() => showList({ facets: { expiry: '90' } })} />
            <Stat label="Renewal margin" value={data.economics.costedDomains ? formatPaise(data.economics.revenuePaise - data.economics.costPaise) : '—'} hint={data.economics.costedDomains ? `${bpsLabel(marginOf(data.economics.revenuePaise, data.economics.costPaise))} across ${data.economics.costedDomains} costed domains` : 'Sync registrar costs in Pricing'} tone="text-emerald-500" onClick={() => onView('sales')} />
          </div>
          {lifetime ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Lifetime domain revenue" value={formatPaise(lifetime.netPaise)} hint={`${lifetime.orders} paid orders`} onClick={() => onView('sales')} />
              <Stat label="Lifetime gross profit" value={lifetime.costedOrders ? formatPaise(lifetime.profitPaise) : '—'} hint={lifetime.costedOrders ? `${bpsLabel(lifetime.marginBps)} margin` : 'Costs not synced'} onClick={() => onView('sales')} />
              <Stat label="Extensions on sale" value={extensions.filter((e) => e.row.enabled).length} hint={uncosted ? `${uncosted} without a registrar cost` : 'All costs synced'} tone={uncosted ? 'text-amber-500' : ''} onClick={() => onView('sales')} />
              <Stat label="Renewal billing off" value={data.domains.filter((d) => d.autoRenew === false).length} hint={`${data.domains.filter((d) => d.autoRenew == null).length} not set up`} onClick={() => showList({ facets: { auto: 'no' } })} />
            </div>
          ) : null}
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
          <DomainAnalyticsView data={data.analytics} onFilter={(kind, value) => showList(kind === 'status' ? { status: value } : kind === 'tld' ? { facets: { tld: value } } : { q: value })} />
          <section className={card}>
            <div className="mb-1 flex justify-between"><h3 className="text-sm font-semibold">Recent activity</h3><button type="button" className="text-xs text-signal" onClick={() => onView('activity')}>Open log</button></div>
            <OpList ops={data.operations.slice(0, 8)} />
          </section>
        </>
      ) : null}

      {view === 'domains' && selected ? (
        <DomainDetail key={selected.id} d={selected} busy={busy} onBack={() => setSelectedId(null)} onChanged={() => void load()} run={run} op={op} />
      ) : null}

      {view === 'domains' && !selected ? (
        <div className="space-y-3">
          <DeskToolbar desk={desk} query={q} onQuery={setQ} placeholder="Search domain, customer, nameserver, or note" status={status} onStatus={setStatus}
            statuses={[{ value: 'attention', label: 'Needs attention' }, ...Object.entries(STATUS).map(([value, [label]]) => ({ value, label })), { value: 'frozen', label: 'Paused by staff' }]}
            presets={[
              { label: 'All' }, { label: 'Needs attention', status: 'attention' }, { label: 'Expiring in 30 days', filters: { facets: { expiry: '30' }, sort: 'expiry', dir: 'asc' } },
              { label: 'Billing off', filters: { facets: { auto: 'no' } } }, { label: 'Unlocked', filters: { facets: { lock: 'no' } } },
              { label: 'Low margin', filters: { facets: { margin: 'low' } } }, { label: 'Stale sync', filters: { facets: { sync: 'stale' } } },
            ]} />
          <BulkBar count={picked.length} onClear={() => setPicked([])} busy={busy}>
            <select aria-label="Bulk action" value={bulk} onChange={(e) => setBulk(e.target.value)} className={ctlCls}>{BULK.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {bulk === 'nameservers' ? <input aria-label="Nameservers" value={bulkNs} onChange={(e) => setBulkNs(e.target.value)} placeholder="ns1.example.net, ns2.example.net" className={`${ctlCls} flex-1 min-w-[200px]`} /> : null}
            {bulk === 'freeze' ? <input aria-label="Pause reason" value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="Reason shown to customers" className={`${ctlCls} flex-1 min-w-[200px]`} /> : null}
            <button type="button" disabled={busy || (bulk === 'freeze' && !bulkReason.trim())} className={btnPrimary} onClick={async () => {
              if (!window.confirm(`Apply "${BULK.find(([k]) => k === bulk)?.[1]}" to ${picked.length} domains?`)) return;
              const b = await op('bulk', { operation: bulk, serviceIds: picked, nameservers: bulkNs.split(/[\s,]+/).filter(Boolean), reason: bulkReason });
              if (b) { setResults((b.results || []).filter((r: { ok: boolean }) => !r.ok)); setPicked([]); }
            }}>Apply</button>
            <button type="button" className={btn} onClick={() => desk.exportCsv(all.filter((d) => picked.includes(d.id)))}>Export selected</button>
          </BulkBar>
          {results.map((r) => <p key={r.serviceId} className="text-xs text-red-500">{data.domains.find((d) => d.id === r.serviceId)?.domain}: {r.message}</p>)}
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-sm">
              <thead className="bg-ink-surface text-xs text-text-muted-v4">
                <tr>
                  <th className="w-8 px-3 py-2"><input type="checkbox" aria-label="Select all" checked={picked.length > 0 && desk.visible.slice(0, 25).every((d) => picked.includes(d.id))} onChange={(e) => setPicked(e.target.checked ? desk.visible.slice(0, 25).map((d) => d.id) : [])} /></th>
                  {['Domain', 'Customer', 'Status', 'Expires', 'Security', 'Paid', 'Renewal', 'Cost · margin', 'Synced'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {desk.visible.map((d) => {
                  const days = daysUntil(d.expires);
                  return (
                    <tr key={d.id} className="hover:bg-ink-surface">
                      <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${d.domain}`} checked={picked.includes(d.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.id].slice(0, 25) : p.filter((x) => x !== d.id)))} /></td>
                      <td className="px-3 py-2"><button type="button" onClick={() => setSelectedId(d.id)} className="font-medium hover:text-signal">{d.domain || 'Unnamed'}</button>{d.frozen ? <span className="ml-2 text-[10px] text-amber-500">Paused</span> : null}<RecordTags meta={meta.get(d.id)} /></td>
                      <td className="px-3 py-2 text-xs text-text-secondary-v4">{d.email || d.userId.slice(0, 8)}</td>
                      <td className={`px-3 py-2 text-xs ${STATUS[d.lifecycle][1]}`}>{STATUS[d.lifecycle][0]}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs">{date(d.expires)}{days != null ? <span className="block text-text-muted-v4">{days}d</span> : null}</td>
                      <td className="px-3 py-2 text-xs text-text-secondary-v4">{d.locked == null ? '—' : d.locked ? 'Locked' : 'Unlocked'}{d.privacy ? ' · Private' : ''}</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap tabular-nums">{d.paidOrders ? <>{formatPaise(d.paidPaise)}<span className="block text-text-muted-v4">{d.paidOrders} order{d.paidOrders > 1 ? 's' : ''}</span></> : '—'}</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap tabular-nums">{d.renewalPaise ? formatPaise(d.renewalPaise) : '—'}{d.renewalPaise < d.listRenewalPaise ? <s className="ml-1 text-text-muted-v4">{formatPaise(d.listRenewalPaise)}</s> : null}<span className="block text-text-muted-v4">{d.autoRenew == null ? 'Not set up' : d.autoRenew ? 'Auto' : 'Manual'}</span></td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap tabular-nums">{d.costPaise ? <>{formatPaise(d.costPaise)}<span className="block"><Margin bps={marginOf(d.renewalPaise, d.costPaise)} /></span></> : '—'}</td>
                      <td className="px-3 py-2 text-xs text-text-muted-v4">{date(d.checkedAt)}</td>
                    </tr>
                  );
                })}
                {!desk.visible.length ? <tr><td colSpan={10} className="p-6 text-center text-text-muted-v4">No domains match.</td></tr> : null}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>
        </div>
      ) : null}

      {view === 'sales' ? <DomainSales sales={sales} extensions={extensions} onOpen={open} /> : null}
      {view === 'quote' ? <DomainQuoteTool /> : null}

      {view === 'transfers' ? (
        <section className="space-y-3">
          <p className="text-xs text-text-muted-v4">Submitting a transfer charges the selected registrar account. Authorization codes are never shown.</p>
          <DeskToolbar desk={tDesk} query={tq} onQuery={setTq} placeholder="Search transfer or customer" status={transferStatus} onStatus={setTransferStatus}
            statuses={['pending', 'failed', 'awaiting_payment', 'completed', 'rejected', 'cancelled']}
            presets={[{ label: 'All' }, { label: 'Waiting for review', status: 'pending' }, { label: 'Failed', status: 'failed' }, { label: 'Awaiting payment', status: 'awaiting_payment' }]} />
          <div className="rounded-2xl border border-hairline">
            <div className="divide-y divide-hairline">
              {tDesk.visible.map((t) => {
                const ext = extensions.filter((e) => t.domain.endsWith(e.tld)).sort((a, b) => b.tld.length - a.tld.length)[0];
                return (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{t.domain} <span className="text-xs text-text-muted-v4">{t.status.replace('_', ' ')}{t.service_id ? ' · paid' : ''}</span></p>
                      <p className="text-xs text-text-muted-v4">{t.email} · {time(t.created_at)}{t.response_detail ? ` · ${t.response_detail}` : ''}</p>
                      {ext ? <p className="text-xs text-text-muted-v4">Sells for {formatPaise(ext.transfer.sell)}{ext.transfer.cost ? <> · costs {formatPaise(ext.transfer.cost)} · <Margin bps={ext.transfer.marginBps} /></> : null}</p> : null}
                      {transferInfo[t.id] ? <p className="text-xs text-signal">{transferInfo[t.id]}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {t.service_id ? <button type="button" className={small} onClick={() => open(t.service_id!)}>Domain</button> : null}
                      {t.service_id ? <a href={`/admin/services/?q=${encodeURIComponent(t.service_id)}`} className={small}>Refund or cancel</a> : null}
                      {t.status === 'completed' && data.registrar.live ? <button type="button" disabled={busy} className={small} onClick={async () => {
                        const b = await op('transfer-check', { operationId: t.id }, false);
                        if (b?.transfer) setTransferInfo((m) => ({ ...m, [t.id]: [b.transfer.status, b.transfer.date, b.transfer.message].filter(Boolean).join(' · ') }));
                      }}>Check progress</button> : null}
                      {t.status === 'pending' || t.status === 'failed' ? <button type="button" disabled={busy} className="v4-btn-primary px-2.5 py-1 text-xs" onClick={() => { if (window.confirm(`Submit the transfer of ${t.domain} to the selected registrar?`)) void run('execute-domain-transfer', { operationId: t.id }); }}>Submit</button> : null}
                      {['pending', 'failed', 'awaiting_payment'].includes(t.status) ? <button type="button" disabled={busy} className={small} onClick={() => { const reason = window.prompt('Reason shown to the customer'); if (reason?.trim()) void op('reject-transfer', { operationId: t.id, reason }); }}>Reject</button> : null}
                    </div>
                  </div>
                );
              })}
              {!tDesk.visible.length ? <p className="p-6 text-center text-sm text-text-muted-v4">No transfer requests match.</p> : null}
            </div>
            <DeskPager desk={tDesk} />
          </div>
        </section>
      ) : null}

      {view === 'customers' ? (
        <div className="space-y-3">
          <DeskToolbar desk={cDesk} query={cq} onQuery={setCq} placeholder="Search customer or policy" />
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-sm">
              <thead className="bg-ink-surface text-xs text-text-muted-v4"><tr>{['Customer', 'Domains', 'Needs attention', 'Lifetime revenue', 'Annual renewal', 'Margin', 'Next expiry', 'Policy', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-hairline">
                {cDesk.visible.map((c) => (
                  <tr key={c.userId}>
                    <td className="px-3 py-2"><Link href={`/admin/users/?q=${encodeURIComponent(c.email || c.userId)}`} className="hover:text-signal">{c.email || c.userId}</Link></td>
                    <td className="px-3 py-2">{c.domains}</td>
                    <td className={`px-3 py-2 ${c.attention ? 'text-amber-500' : ''}`}>{c.attention}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPaise(c.paidPaise || 0)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPaise(c.renewalPaise)}</td>
                    <td className="px-3 py-2 text-xs"><Margin bps={marginOf(c.renewalPaise, c.costPaise)} /></td>
                    <td className="px-3 py-2 text-xs whitespace-nowrap">{date(c.nextExpiry)}</td>
                    <td className="px-3 py-2 text-xs">{c.policy || 'Standard'}{c.discountBps ? ` · ${bpsLabel(c.discountBps)} off` : ''}{c.restricted ? <span className="block text-amber-500">Restricted</span> : null}</td>
                    <td className="px-3 py-2 text-right"><button type="button" className={small} onClick={() => showList({ q: c.email })}>View domains</button></td>
                  </tr>
                ))}
                {!cDesk.visible.length ? <tr><td colSpan={9} className="p-6 text-center text-text-muted-v4">No domain customers match.</td></tr> : null}
              </tbody>
            </table>
            <DeskPager desk={cDesk} />
          </div>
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
                  {([['Only at registrar', recon.unlinked.map((u) => ({ key: u.domain, text: `${u.domain} · expires ${u.expires || '—'}`, link: u.domain }))],
                    ['Missing at registrar', recon.missing.map((m) => ({ key: m.id, text: m.domain, id: m.id }))],
                    ['Expiry mismatch', recon.expiryMismatch.map((m) => ({ key: m.id, text: `${m.domain}: ${m.local} here, ${m.remote} at registrar`, id: m.id }))]] as Array<[string, Array<{ key: string; text: string; id?: string; link?: string }>]>).map(([title, rows]) => (
                    <div key={title}>
                      <p className="text-xs font-semibold">{title} ({rows.length})</p>
                      {rows.slice(0, 100).map((r) => <p key={r.key} className="text-xs text-text-secondary-v4">{r.id ? <button type="button" className="hover:text-signal" onClick={() => open(r.id!)}>{r.text}</button> : r.text}{r.link ? <button type="button" className="ml-2 text-signal" onClick={() => { setLinking(r.link!); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Link to customer</button> : null}</p>)}
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
            <section className={card}>
              <h3 className="mb-2 text-sm font-semibold">Sync runs</h3>
              {data.runs.length ? <AutoToolbar desk={runDesk} placeholder="Search sync runs" /> : null}
              {!data.runs.length ? <p className="mt-2 text-sm text-text-muted-v4">No runs yet.</p> : runDesk.visible.map((r) => (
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
              <DeskPager desk={runDesk} />
            </section>
          </div>
        </div>
      ) : null}

      {view === 'api' ? (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <ApiUsageSummary usage={data.api} />
            <section className={`${card} space-y-2`}>
              <h3 className="text-sm font-semibold">Active customer API keys</h3>
              {data.keys.length ? <AutoToolbar desk={keyDesk} placeholder="Search key or customer" /> : null}
              {!keyDesk.visible.length ? <p className="text-sm text-text-muted-v4">No domain API keys.</p> : keyDesk.visible.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2 text-sm">
                  <div className="min-w-0"><p>{k.name} <span className="font-mono text-xs text-text-muted-v4">{k.prefix}…</span></p><p className="text-xs text-text-muted-v4">{k.email} · {k.scopes.join(', ')} · {k.calls || 0} calls in 30d · last used {date(k.lastUsedAt)}{k.expiresAt ? ` · expires ${date(k.expiresAt)}` : ''}</p></div>
                  <button type="button" disabled={busy} className={small} onClick={() => { if (window.confirm(`Revoke ${k.name}?`)) void op('revoke-key', { keyId: k.id }); }}>Revoke</button>
                </div>
              ))}
              <DeskPager desk={keyDesk} />
            </section>
          </div>
          <DomainApiCalls keys={data.keys} />
        </div>
      ) : null}

      {view === 'activity' ? <DomainLog onOpen={open} /> : null}
    </div>
  );
}

function DomainDetail({ d, busy, onBack, onChanged, run, op }: {
  d: Domain; busy: boolean; onBack: () => void; onChanged: () => void;
  run: (action: string, payload: Record<string, unknown>) => Promise<unknown>;
  op: (name: string, payload?: Record<string, unknown>) => Promise<unknown>;
}) {
  const [detail, setDetail] = useState<DomainDetailData | null>(null);
  const [tab, setTab] = useState<'manage' | 'billing' | 'lifecycle' | 'history'>('manage');
  const [ctl, setCtl] = useState({ frozen: d.frozen, freezeReason: d.freezeReason, note: d.staffNote });
  const [years, setYears] = useState(1);
  const loadOps = useCallback(() => { void call('domain-console', { op: 'detail', serviceId: d.id }).then((b) => setDetail(b as DomainDetailData)).catch(() => setDetail(null)); }, [d.id]);
  useEffect(() => { loadOps(); }, [loadOps, d]);
  const ops = detail?.operations || [];
  const canRegister = !d.registrarStatus || ['failed', 'staff', 'pending'].includes(d.registrarStatus);
  const margin = marginOf(d.renewalPaise, d.costPaise);

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-text-secondary-v4"><ArrowLeft className="h-4 w-4" /> All domains</button>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-3">
          <section className={`${card} space-y-3`}>
            <div>
              <h2 className="text-lg font-semibold break-all">{d.domain} <span className={`ml-1 text-xs font-medium ${STATUS[d.lifecycle][1]}`}>{STATUS[d.lifecycle][0]}</span></h2>
              <p className="text-xs text-text-muted-v4"><Link href={`/admin/users/?q=${encodeURIComponent(d.email || d.userId)}`} className="hover:text-signal">{d.email}</Link> · {d.message || d.lifecycleLabel}</p>
            </div>
            {canRegister ? <button type="button" disabled={busy} className={primaryCls} onClick={() => { if (window.confirm(`Register ${d.domain} at the selected registrar now? This charges the registrar account.`)) void run('register-domain', { serviceId: d.id }); }}>Register domain</button> : null}
            {d.registrarStatus === 'renew_failed' ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/40 p-3 text-sm">
                <span>Retry the failed renewal for</span>
                <select aria-label="Years" value={years} onChange={(e) => setYears(Number(e.target.value))} className={`${fieldCls} !w-auto`}>{Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y}y</option>)}</select>
                <button type="button" disabled={busy} className={primaryCls} onClick={() => { if (window.confirm(`Renew ${d.domain} for ${years} year(s) at the selected registrar?`)) void op('retry-renewal', { serviceId: d.id, years }); }}>Retry renewal</button>
                {d.costPaise ? <span className="text-xs text-text-muted-v4">Registrar cost about {formatPaise(d.costPaise * years)}</span> : null}
              </div>
            ) : null}
            <div role="tablist" className="flex flex-wrap gap-1.5">
              {([['manage', 'Settings and DNS'], ['billing', 'Pricing and billing'], ['lifecycle', 'Lifecycle'], ['history', `History (${ops.length})`]] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? btnPrimary : btn} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            {tab === 'manage' ? (
              <DomainControls serviceId={d.id} domain={d.domain} transport={staffTransport} nameservers={d.nameservers} locked={d.locked} privacy={d.privacy}
                registered={d.registrarStatus === 'registered'} forwardUrl={d.forwardUrl} privacySupported={d.privacySupported}
                transferring={d.registrarStatus === 'transfer_pending'} onDone={() => { onChanged(); loadOps(); }} />
            ) : null}
            {tab === 'history' ? <OpList ops={ops} /> : null}
          </section>
          {tab === 'billing' ? (detail ? <DomainBilling detail={detail} /> : <Loader2 className="h-4 w-4 animate-spin" />) : null}
          {tab === 'lifecycle' ? <DomainLifecycleControls d={d} busy={busy} op={op} /> : null}
          <RecordOps entity="service" id={d.id} label={d.domain} customerEmail={d.email} userId={d.userId}
            links={[{ href: `/admin/services/?q=${encodeURIComponent(d.domain || d.id)}`, label: 'Service desk' }]} />
        </div>
        <aside className="min-w-0 space-y-4">
          <section className={`${card} space-y-1.5 text-sm`}>
            {([
              ['Registered', date(d.registeredAt)], ['Issued', date(d.issuedAt)], ['Expires', date(d.expires)], ['Billing renewal', date(d.renewalDate)],
              ['Registrar', `${d.provider || '—'}${d.environment === 'sandbox' ? ' (sandbox)' : ''}`], ['Last synced', time(d.checkedAt)],
            ] as const).map(([k, v]) => (
              <p key={k} className="flex justify-between gap-2"><span className="text-text-muted-v4">{k}</span><span className="text-right">{v}</span></p>
            ))}
            <div className="my-2 border-t border-hairline" />
            <p className="flex justify-between gap-2"><span className="text-text-muted-v4">Catalog renewal</span><span>{formatPaise(d.listRenewalPaise || d.renewalPaise)}</span></p>
            {d.renewalPaise < d.listRenewalPaise ? <p className="flex justify-between gap-2" title={(d.discountReasons || []).join(', ')}><span className="text-text-muted-v4">Customer discount</span><span>−{formatPaise(d.listRenewalPaise - d.renewalPaise)}</span></p> : null}
            <p className="flex justify-between gap-2 font-medium"><span>Customer pays</span><span>{formatPaise(d.renewalPaise)}/yr</span></p>
            <p className="flex justify-between gap-2"><span className="text-text-muted-v4">Registrar cost</span><span>{d.costPaise ? formatPaise(d.costPaise) : '—'}</span></p>
            <p className="flex justify-between gap-2"><span className="text-text-muted-v4">Profit per renewal</span><span>{d.costPaise ? <>{formatPaise(d.renewalPaise - d.costPaise)} · <Margin bps={margin} /></> : '—'}</span></p>
            {d.lastPaidAt ? <p className="flex justify-between gap-2"><span className="text-text-muted-v4">Last paid</span><span>{formatPaise(d.lastPaidPaise)} for {d.lastPaidYears}y</span></p> : null}
            <label className="flex items-center gap-2 pt-1"><input type="checkbox" disabled={busy} checked={d.autoRenew === true} onChange={(e) => void op('auto-renew', { serviceId: d.id, enabled: e.target.checked })} />Renewal billing</label>
          </section>
          <form className={`${card} space-y-2`} onSubmit={(e) => { e.preventDefault(); void op('staff-control', { serviceId: d.id, ...ctl }); }}>
            <h3 className="text-sm font-semibold">Staff controls</h3>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ctl.frozen} onChange={(e) => setCtl({ ...ctl, frozen: e.target.checked })} />Pause customer changes</label>
            {ctl.frozen ? <input aria-label="Reason" required value={ctl.freezeReason} onChange={(e) => setCtl({ ...ctl, freezeReason: e.target.value })} placeholder="Reason shown to customer" className={fieldCls} /> : null}
            <textarea aria-label="Internal note" rows={3} value={ctl.note} onChange={(e) => setCtl({ ...ctl, note: e.target.value })} placeholder="Internal note" className={fieldCls} />
            <button type="submit" disabled={busy} className={secondaryCls}>Save</button>
          </form>
        </aside>
      </div>
    </div>
  );
}
