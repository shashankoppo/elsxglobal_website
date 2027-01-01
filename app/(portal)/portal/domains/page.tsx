'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Globe, Lock, Plus, Search, Unlock } from 'lucide-react';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DomainControls, type DomainTemplateView } from '@/components/domains/domain-controls';
import { DomainAnalyticsView, downloadText } from '@/components/domains/domain-analytics';
import {
  DomainApiSection, DomainTemplates, PortalDomainPricing, type DomainApiKeyView, type DomainApiUsageView,
} from '@/components/domains/domain-console-sections';
import { buildDomainAnalytics, operationLabel, toCsv } from '@/lib/domains/analytics';
import type { DomainPriceBook } from '@/lib/domains/pricing';
import { TransferRequestForm } from '@/components/domains/transfer-request-form';
import { daysUntil, domainCheckoutHref } from '@/lib/domains/catalog';
import {
  DomainDefaults, DomainLabels, DomainWatchlist, PortfolioOverview, domainAction,
  type DomainAccount, type DomainActionResult, type WatchRow,
} from '@/components/domains/domain-account';
import type { DomainLifecycle } from '@/lib/domains/lifecycle';
import { DEFAULT_DOMAIN_PREFERENCES, type DomainPreferences, type PortfolioReport } from '@/lib/domains/portfolio';
import { registrarProviderLabel } from '@/lib/domains/lifecycleDesk';
import { formatPaise } from '@/lib/i18n/format';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';
import { DomainRegistrarPanel } from './registrar-panel';
import type { RegistrarCapabilities } from '@/lib/domains/registrarCapabilities';

const DESK_WORKFLOW_ID = 'domain-list';

type RegistrarDesk = {
  provider: string;
  connected: boolean;
  configured: boolean;
  sandbox: boolean;
  message: string;
  capabilities: RegistrarCapabilities;
};

type DomainRow = {
  id: string;
  domain: string | null;
  plan_id: string | null;
  plan_name: string | null;
  status: string | null;
  created_at?: string | null;
  issued_at: string | null;
  renewal_date: string | null;
  privacy_supported?: boolean;
  frozen?: string | null;
  manageable?: boolean;
  renewal_options?: Array<{ years: number; paise: number }>;
  renewal_paise?: number;
  auto_renew?: boolean | null;
  tags?: string[];
  note?: string;
  lifecycle: DomainLifecycle;
  lifecycleLabel: string;
  registrar: {
    status?: string;
    expires?: string | null;
    locked?: boolean | null;
    privacy?: boolean | null;
    checked_at?: string | null;
    nameservers?: string[];
    message?: string | null;
    forward_url?: string | null;
    forward_type?: string | null;
    verification_required?: boolean;
  } | null;
};

type Activity = { id: string; service_id: string | null; domain: string; operation: string; status: string; actor?: string | null; response_detail?: string | null; created_at?: string | null };

const VIEWS = [
  ['domains', 'Domains'], ['analytics', 'Analytics'], ['transfers', 'Transfers'], ['watchlist', 'Watchlist'],
  ['templates', 'Templates'], ['pricing', 'Pricing'], ['api', 'API'], ['defaults', 'Defaults'], ['activity', 'Activity'],
] as const;
type View = (typeof VIEWS)[number][0];

const LIFECYCLE: Record<DomainLifecycle, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'text-emerald-500 bg-emerald-500/10' },
  expiring_soon: { label: 'Expiring soon', tone: 'text-amber-500 bg-amber-500/10' },
  expired: { label: 'Expired', tone: 'text-red-500 bg-red-500/10' },
  renew_failed: { label: 'Renewal failed', tone: 'text-red-500 bg-red-500/10' },
  pending_registration: { label: 'Registering', tone: 'text-sky-500 bg-sky-500/10' },
  transfer_pending: { label: 'Transfer pending', tone: 'text-sky-500 bg-sky-500/10' },
  unconfirmed: { label: 'Needs sync', tone: 'text-text-muted-v4 bg-ink-surface-2' },
};

const BULK = [
  ['sync', 'Sync'], ['lock', 'Lock'], ['unlock', 'Unlock'], ['privacy-on', 'Privacy on'], ['privacy-off', 'Privacy off'],
  ['auto-renew-on', 'Renewal billing on'], ['auto-renew-off', 'Renewal billing off'], ['nameservers', 'Change nameservers'],
] as const;

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'pending', label: 'Pending' },
] as const;

function matchesFilter(row: DomainRow, filter: (typeof FILTERS)[number]['id']) {
  if (filter === 'active') return row.lifecycle === 'active';
  if (filter === 'attention') return ['expiring_soon', 'expired', 'renew_failed'].includes(row.lifecycle);
  if (filter === 'pending') return ['pending_registration', 'transfer_pending', 'unconfirmed'].includes(row.lifecycle);
  return true;
}

function expiryOf(row: DomainRow) {
  return row.registrar?.expires || null;
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? value : at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Badge({ state }: { state: DomainLifecycle }) {
  const meta = LIFECYCLE[state] || LIFECYCLE.unconfirmed;
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.tone}`}>{meta.label}</span>;
}

export default function PortalDomainsPage() {
  const [rows, setRows] = useState<DomainRow[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setViewState] = useState<View>('domains');
  const [pricing, setPricing] = useState<DomainPriceBook | null>(null);
  const [templates, setTemplates] = useState<DomainTemplateView[]>([]);
  const [apiKeys, setApiKeys] = useState<DomainApiKeyView[]>([]);
  const [apiUsage, setApiUsage] = useState<DomainApiUsageView | null>(null);
  const [actQuery, setActQuery] = useState('');
  const [failedOnly, setFailedOnly] = useState(false);
  const setView = (next: View) => {
    setViewState(next);
    const url = new URL(window.location.href);
    if (next === 'domains') url.searchParams.delete('view'); else url.searchParams.set('view', next);
    window.history.replaceState(window.history.state, '', url.toString());
  };
  const [portfolio, setPortfolio] = useState<PortfolioReport | null>(null);
  const [preferences, setPreferences] = useState<DomainPreferences>(DEFAULT_DOMAIN_PREFERENCES);
  const [watchlist, setWatchlist] = useState<WatchRow[]>([]);
  const [account, setAccount] = useState<DomainAccount | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [bulkOp, setBulkOp] = useState<string>('sync');
  const [bulkNs, setBulkNs] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [sort, setSort] = useState<'name' | 'expiry' | 'price' | 'newest'>('expiry');
  const [renewYears, setRenewYears] = useState(1);
  const [error, setError] = useState('');
  const [registrar, setRegistrar] = useState<RegistrarDesk | null>(null);
  const selected = rows.find((row) => row.id === selectedId) || null;

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === 'string' ? json.error : 'Could not load domains');
        return;
      }
      setRows(Array.isArray(json.services) ? (json.services as DomainRow[]) : []);
      setActivity(Array.isArray(json.activity) ? (json.activity as Activity[]) : []);
      setPortfolio(json.portfolio || null);
      setPreferences(json.preferences || DEFAULT_DOMAIN_PREFERENCES);
      setWatchlist(Array.isArray(json.watchlist) ? json.watchlist : []);
      setAccount(json.account || null);
      setPricing(json.pricing || null);
      setTemplates(Array.isArray(json.templates) ? json.templates : []);
      setApiKeys(Array.isArray(json.apiKeys) ? json.apiKeys : []);
      setApiUsage(json.apiUsage || null);
      setRegistrar(json.registrar && typeof json.registrar === 'object' ? json.registrar as RegistrarDesk : null);
      setError('');
    } catch {
      setError('Could not load domains');
    } finally {
      setLoading(false);
    }
  }, []);

  useDeskSync({ path: '/portal/domains', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get('id');
    if (initial) setSelectedId(initial);
    const v = params.get('view');
    if (VIEWS.some(([id]) => id === v)) setViewState(v as View);
    void load();
  }, [load]);

  const open = (id: string | null) => {
    setSelectedId(id);
    setRenewYears(preferences.defaultYears);
    setNotice(null);
    const next = new URL(window.location.href);
    if (id) next.searchParams.set('id', id);
    else next.searchParams.delete('id');
    window.history.replaceState(window.history.state, '', next.toString());
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows
      .filter((row) => matchesFilter(row, filter) && (!tag || (row.tags || []).includes(tag))
        && (!needle || `${row.domain || ''} ${(row.tags || []).join(' ')} ${row.note || ''}`.toLowerCase().includes(needle)))
      .sort((a, b) => {
        if (sort === 'name') return (a.domain || '').localeCompare(b.domain || '');
        if (sort === 'price') return (b.renewal_paise || 0) - (a.renewal_paise || 0);
        if (sort === 'newest') return Date.parse(b.issued_at || '') - Date.parse(a.issued_at || '') || 0;
        return (daysUntil(expiryOf(a)) ?? Infinity) - (daysUntil(expiryOf(b)) ?? Infinity);
      });
  }, [rows, query, filter, sort, tag]);

  const exportCsv = () => downloadText('domains.csv', toCsv([
    ['Domain', 'Status', 'Expires', 'Locked', 'Privacy', 'Nameservers', 'Renewal billing', 'Renewal INR', 'Tags'],
    ...visible.map((row) => [row.domain, LIFECYCLE[row.lifecycle]?.label, expiryOf(row), row.registrar?.locked, row.registrar?.privacy, (row.registrar?.nameservers || []).join(' '), row.auto_renew, (row.renewal_paise || 0) / 100, (row.tags || []).join(' ')]),
  ]), 'text/csv');

  const analytics = useMemo(() => buildDomainAnalytics(rows.map((row) => ({
    id: row.id, domain: row.domain, lifecycle: row.lifecycle, expires: expiryOf(row), createdAt: row.created_at || row.issued_at,
    locked: row.registrar?.locked ?? null, privacy: row.registrar?.privacy ?? null, autoRenew: row.auto_renew ?? null,
    nameservers: row.registrar?.nameservers || [], checkedAt: row.registrar?.checked_at || null, renewalPaise: row.renewal_paise || 0, tags: row.tags,
  })), activity), [rows, activity]);
  const shownActivity = activity.filter((a) => (!failedOnly || a.status === 'failed')
    && (!actQuery || `${a.domain} ${operationLabel(a.operation)} ${a.response_detail || ''}`.toLowerCase().includes(actQuery.toLowerCase())));

  const options = selected?.renewal_options || [];
  const lastOption = options[options.length - 1];
  const chosen = options.find((o) => o.years === renewYears) || (lastOption && renewYears > lastOption.years ? lastOption : options[0]);
  const allTags = Array.from(new Set(rows.flatMap((row) => row.tags || []))).sort();
  const act = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    const result = await domainAction(action, payload);
    setBusy(false);
    setNotice(result);
    if (result.ok) {
      if (action === 'bulk') setChecked([]);
      await load();
    }
  };
  const attention = rows.filter((row) => matchesFilter(row, 'attention'));

  return (
    <ProductConsole
      deskId="domains"
      actions={<Link href="/vaulthost/domains/" className="v4-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm"><Plus className="h-4 w-4" /> Register domain</Link>}
      metrics={[
        { label: 'Domains', value: rows.length },
        { label: 'Active', value: rows.filter((row) => row.lifecycle === 'active' || row.lifecycle === 'expiring_soon').length, tone: 'good' },
        { label: 'Needs attention', value: attention.length, tone: 'warn' },
        { label: 'Pending', value: rows.filter((row) => matchesFilter(row, 'pending')).length },
      ]}
    >
      <ProviderStatusBanner
        connected={Boolean(registrar?.connected)}
        provider={registrarProviderLabel(registrar?.provider)}
        detail={registrar?.message || 'Registrar status is loading. Local domain inventory stays visible.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Domains" value={rows.length} />
        <HonestMeter label="Registrar" value={registrar ? registrarProviderLabel(registrar.provider) : null} />
        <HonestMeter label="Lock actions" value={registrar?.capabilities.lock.supported ? 'Available' : registrar ? 'Unavailable' : null} />
        <HonestMeter label="Transfer code" value={registrar?.capabilities['email-auth-code'].supported ? 'Available' : registrar ? 'Unavailable' : null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        VaultHost is a NameSilo reseller, not an ICANN registrar. Selected provider APIs run only when credentials are saved. Empty stays empty until a domain is on the account.
        Support: <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>{CONTACT.email.support}</a>
        {' · '}
        <a className="text-signal" href={CONTACT.whatsapp.url}>{CONTACT.phone.primary}</a>
      </p>

      {error ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-hairline p-3 text-sm text-bad">
          {error}
          <button type="button" onClick={() => void load()} className="text-signal">Retry</button>
        </div>
      ) : null}

      {selected ? (
        <div className="space-y-4">
          <button type="button" onClick={() => open(null)} className="inline-flex items-center gap-1.5 text-sm text-text-secondary-v4 hover:text-text-primary-v4">
            <ArrowLeft className="h-4 w-4" /> All domains
          </button>
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="rounded-2xl border border-hairline p-5 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <Globe className="h-5 w-5 text-signal" aria-hidden />
                <h2 className="text-xl font-semibold break-all">{selected.domain || 'Domain not recorded'}</h2>
                <Badge state={selected.lifecycle} />
              </div>
              <p className="text-sm text-text-secondary-v4">{selected.lifecycleLabel}</p>
              {selected.frozen ? <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">Changes are paused by staff: {selected.frozen}</p> : null}
              {selected.registrar?.verification_required ? <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">The registrant email for this domain still needs verification.</p> : null}
              {selected.manageable === false ? (
                <p className="text-sm text-text-muted-v4">An operator seat is required to change this domain&apos;s settings.</p>
              ) : (
                <>
                  {registrar?.provider === 'namesilo' || !registrar?.provider ? (
                    <DomainControls
                      key={selected.id}
                      serviceId={selected.id}
                      domain={(selected.domain || '').toLowerCase()}
                      templates={templates}
                      forwardUrl={selected.registrar?.forward_url}
                      forwardType={selected.registrar?.forward_type}
                      privacySupported={selected.privacy_supported !== false}
                      transferring={selected.registrar?.status === 'transfer_pending'}
                      nameservers={selected.registrar?.nameservers || []}
                      locked={selected.registrar?.locked ?? null}
                      privacy={selected.registrar?.privacy ?? null}
                      registered={selected.registrar?.status === 'registered'}
                      connected={Boolean(registrar?.connected)}
                      connectedMessage={registrar?.message}
                      onDone={() => void load()}
                    />
                  ) : (
                    <>
                      <DomainRegistrarPanel
                        key={`${selected.id}-ops`}
                        serviceId={selected.id}
                        domain={(selected.domain || '').toLowerCase()}
                        nameservers={selected.registrar?.nameservers || []}
                        locked={selected.registrar?.locked ?? null}
                        privacy={selected.registrar?.privacy ?? null}
                        registered={selected.registrar?.status === 'registered'}
                        connected={Boolean(registrar?.connected)}
                        capabilities={registrar?.capabilities || null}
                        privacySupported={selected.privacy_supported !== false}
                        onDone={() => void load()}
                      />
                      <p className="text-xs text-text-muted-v4">Forwarding, DNSSEC, and glue records stay on the NameSilo reseller path. This domain is on {registrar.provider}.</p>
                    </>
                  )}
                  <p className="text-xs text-text-muted-v4">
                    <Link href={`/portal/domains/settings/?id=${encodeURIComponent(selected.id)}`} className="text-signal">Open lock, nameservers, auth code, and renew settings</Link>
                    {' · '}
                    <Link href={`/portal/domains/zone/overview/?id=${encodeURIComponent(selected.id)}`} className="text-signal">Open zone overview</Link>
                  </p>
                </>
              )}
            </div>
            <aside className="space-y-4">
              <div className="rounded-2xl border border-hairline p-5 space-y-3">
                <h3 className="text-sm font-semibold">Renewal</h3>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2"><dt className="text-text-muted-v4">Expires</dt><dd>{formatDate(expiryOf(selected))}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-text-muted-v4">Registered</dt><dd>{formatDate(selected.issued_at)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-text-muted-v4">Last synced</dt><dd>{formatDate(selected.registrar?.checked_at)}</dd></div>
                </dl>
                {selected.manageable !== false && selected.auto_renew != null ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={selected.auto_renew} disabled={busy} onChange={(e) => void act('auto-renew', { serviceId: selected.id, enabled: e.target.checked })} />
                    <span>Renewal billing<span className="block text-xs text-text-muted-v4">Invoice before expiry, paid from wallet or payment link.</span></span>
                  </label>
                ) : null}
                {notice ? <p role="status" className={`text-xs ${notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{notice.message}</p> : null}
                {selected.plan_id && chosen ? (
                  <>
                    <label className="block text-xs text-text-muted-v4">Extend by
                      <select value={chosen.years} onChange={(e) => setRenewYears(Number(e.target.value))} className="mt-1 w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm text-text-primary-v4">
                        {options.map((o) => <option key={o.years} value={o.years}>{o.years} {o.years === 1 ? 'year' : 'years'} · {formatPaise(o.paise)}</option>)}
                      </select>
                    </label>
                    <Link href={domainCheckoutHref(selected.plan_id, selected.domain || undefined, chosen.years, selected.id)} className="v4-btn-primary block px-4 py-2 text-center text-sm">Renew domain</Link>
                  </>
                ) : selected.plan_id ? <p className="text-xs text-text-muted-v4">This domain is at its maximum registration term.</p> : null}
                <div className="flex flex-col gap-1.5 pt-1 text-xs">
                  <Link href={`/portal/service/${selected.id}/`} className="text-text-secondary-v4 hover:text-text-primary-v4">Billing and service details</Link>
                  {selected.domain ? <Link href={`/vaulthost/domains/whois/?domain=${encodeURIComponent(selected.domain)}`} className="text-text-secondary-v4 hover:text-text-primary-v4">View public WHOIS</Link> : null}
                </div>
              </div>
              {selected.manageable !== false ? <DomainLabels key={selected.id} serviceId={selected.id} tags={selected.tags || []} note={selected.note || ''} onChanged={() => void load()} /> : null}
              <div className="rounded-2xl border border-hairline p-5">
                <h3 className="text-sm font-semibold">Recent activity</h3>
                <ActivityList items={activity.filter((item) => item.service_id === selected.id).slice(0, 6)} />
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <>
          <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-hairline">
            {VIEWS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 ${view === id ? 'border-signal font-medium text-text-primary-v4' : 'border-transparent text-text-muted-v4'}`}>{label}</button>
            ))}
          </div>

          {view === 'transfers' ? (
            loading ? (
              <div className="space-y-2" aria-label="Loading transfers">{[0, 1].map((i) => <div key={i} className="h-14 rounded-xl bg-ink-surface-2 animate-pulse" />)}</div>
            ) : (
              <div className="max-w-2xl space-y-3 rounded-2xl border border-hairline p-5">
                <TransferRequestForm embedded />
                <p className="text-xs text-text-muted-v4">If a transfer failed, submit the domain and authorization code again. The previous request is reused. VaultHost submits inbound transfers through the selected registrar after staff review.</p>
              </div>
            )
          ) : null}
          {view === 'watchlist' ? <DomainWatchlist rows={watchlist} onChanged={() => void load()} /> : null}
          {view === 'defaults' ? (loading ? null : <DomainDefaults preferences={preferences} account={account} onChanged={() => void load()} />) : null}
          {view === 'analytics' ? (rows.length ? (
            <DomainAnalyticsView data={analytics} onFilter={(kind, value) => {
              setQuery(kind === 'tld' ? value : '');
              setTag(kind === 'tag' ? value : '');
              setFilter(kind !== 'status' ? 'all' : value === 'active' ? 'active' : ['expiring_soon', 'expired', 'renew_failed'].includes(value) ? 'attention' : 'pending');
              setView('domains');
            }} />
          ) : <ConsoleEmpty title="No analytics yet" hint="Analytics appear once you have a domain." />) : null}
          {view === 'templates' ? <DomainTemplates templates={templates} domains={rows.filter((r) => r.manageable !== false && r.registrar?.status === 'registered').map((r) => ({ id: r.id, domain: r.domain || '' }))} onChanged={() => void load()} /> : null}
          {view === 'pricing' && pricing ? <PortalDomainPricing book={pricing} /> : null}
          {view === 'api' ? <DomainApiSection keys={apiKeys} usage={apiUsage} blocked={Boolean(account?.apiBlocked)} sampleDomain={rows[0]?.domain || ''} onChanged={() => void load()} /> : null}
          {view === 'activity' ? (
            <div className="space-y-3 rounded-2xl border border-hairline p-5">
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Search activity" value={actQuery} onChange={(e) => setActQuery(e.target.value)} placeholder="Search activity" className="min-w-[200px] flex-1 rounded-btn border border-hairline bg-ink px-3 py-2 text-sm" />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={failedOnly} onChange={(e) => setFailedOnly(e.target.checked)} />Failures only</label>
                <button type="button" onClick={() => downloadText('domain-activity.csv', toCsv([['Time', 'Domain', 'Action', 'Status', 'Source', 'Detail'], ...shownActivity.map((a) => [a.created_at, a.domain, operationLabel(a.operation), a.status, a.actor, a.response_detail])]), 'text/csv')} className="v4-btn-secondary px-3 py-2 text-sm">Export</button>
              </div>
              <ActivityList items={shownActivity} showDomain />
            </div>
          ) : null}

          {view === 'domains' ? (
            loading ? (
              <div className="space-y-2" aria-label="Loading domains">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-ink-surface-2 animate-pulse" />)}</div>
            ) : rows.length === 0 ? (
              error ? null : (
                <ConsoleEmpty
                  title="No domains yet"
                  hint="Register a new domain or transfer one you already own."
                  action={<div className="flex gap-2"><Link href="/vaulthost/domains/" className="v4-btn-primary px-4 py-2 text-sm">Find a domain</Link><button type="button" onClick={() => setView('transfers')} className="v4-btn-secondary px-4 py-2 text-sm">Transfer a domain</button></div>}
                />
              )
            ) : (
              <div className="space-y-3">
                {portfolio ? <PortfolioOverview report={portfolio} onOpen={open} onChanged={() => void load()} /> : null}
                {notice ? (
                  <div role="status" className={`rounded-xl border border-hairline px-4 py-3 text-sm ${notice.ok ? 'text-text-primary-v4' : 'text-red-500'}`}>
                    {notice.message}
                    {notice.results?.filter((r) => !r.ok).map((r) => (
                      <p key={r.serviceId} className="text-xs text-red-500">{rows.find((row) => row.id === r.serviceId)?.domain}: {r.message}</p>
                    ))}
                  </div>
                ) : null}
                {checked.length ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-signal/40 bg-signal/5 px-4 py-3 text-sm">
                    <span className="font-medium">{checked.length} selected</span>
                    <select aria-label="Bulk action" value={bulkOp} onChange={(e) => setBulkOp(e.target.value)} className="rounded-btn border border-hairline bg-ink px-3 py-1.5 text-sm">
                      {BULK.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    {bulkOp === 'nameservers' ? <input aria-label="Nameservers" value={bulkNs} onChange={(e) => setBulkNs(e.target.value)} placeholder="ns1.example.com, ns2.example.com" className="min-w-[220px] flex-1 rounded-btn border border-hairline bg-ink px-3 py-1.5 text-sm" /> : null}
                    <button type="button" disabled={busy} onClick={() => void act('bulk', { operation: bulkOp, serviceIds: checked, nameservers: bulkNs.split(/[\s,]+/).filter(Boolean) })} className="v4-btn-primary px-3 py-1.5 text-xs disabled:opacity-50">{busy ? 'Applying' : 'Apply'}</button>
                    <button type="button" onClick={() => setChecked([])} className="text-xs text-text-muted-v4">Clear</button>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="relative flex-1 min-w-[200px]">
                    <span className="sr-only">Search domains</span>
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted-v4" aria-hidden />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your domains" className="w-full rounded-btn border border-hairline bg-ink pl-9 pr-3 py-2 text-sm" />
                  </label>
                  <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-btn border border-hairline bg-ink px-3 py-2 text-sm">
                    {FILTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                  {allTags.length ? (
                    <select aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)} className="rounded-btn border border-hairline bg-ink px-3 py-2 text-sm">
                      <option value="">All tags</option>
                      {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ) : null}
                  <select aria-label="Sort domains" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-btn border border-hairline bg-ink px-3 py-2 text-sm">
                    <option value="expiry">Expiring first</option>
                    <option value="name">Name A–Z</option>
                    <option value="price">Highest renewal</option>
                    <option value="newest">Newest</option>
                  </select>
                  <button type="button" onClick={exportCsv} className="v4-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm"><Download className="h-4 w-4" /> Export</button>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-hairline">
                  <table className="w-full text-sm">
                    <thead className="bg-ink-surface text-xs text-text-muted-v4">
                      <tr>
                        <th className="w-10 px-4 py-3">
                          <input type="checkbox" aria-label="Select all domains" checked={checked.length > 0 && visible.filter((r) => r.manageable !== false).slice(0, 20).every((r) => checked.includes(r.id))}
                            onChange={(e) => setChecked(e.target.checked ? visible.filter((r) => r.manageable !== false).slice(0, 20).map((r) => r.id) : [])} />
                        </th>
                        <th className="px-4 py-3 text-left font-medium">Domain</th>
                        <th className="px-4 py-3 text-left font-medium">Status</th>
                        <th className="px-4 py-3 text-left font-medium">Expires</th>
                        <th className="px-4 py-3 text-left font-medium">Lock</th>
                        <th className="px-4 py-3 text-left font-medium">Privacy</th>
                        <th className="px-4 py-3 text-left font-medium">Renewal</th>
                        <th className="px-4 py-3"><span className="sr-only">Manage</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {visible.map((row) => {
                        const days = daysUntil(expiryOf(row));
                        return (
                          <tr key={row.id} className="hover:bg-ink-surface">
                            <td className="px-4 py-3">
                              {row.manageable !== false ? (
                                <input type="checkbox" aria-label={`Select ${row.domain || 'domain'}`} checked={checked.includes(row.id)} disabled={!checked.includes(row.id) && checked.length >= 20}
                                  onChange={(e) => setChecked((prev) => (e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id)))} />
                              ) : null}
                            </td>
                            <td className="px-4 py-3">
                              <button type="button" onClick={() => open(row.id)} className="font-medium text-text-primary-v4 hover:text-signal text-left">{row.domain || 'Domain not recorded'}</button>
                              {row.tags?.length ? <div className="mt-1 flex flex-wrap gap-1">{row.tags.map((t) => <span key={t} className="rounded bg-ink-surface-2 px-1.5 py-0.5 text-[10px] text-text-secondary-v4">{t}</span>)}</div> : null}
                            </td>
                            <td className="px-4 py-3"><Badge state={row.lifecycle} /></td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {formatDate(expiryOf(row))}
                              {days != null ? <span className="block text-xs text-text-muted-v4">{days >= 0 ? `${days} days left` : `${-days} days ago`}</span> : null}
                            </td>
                            <td className="px-4 py-3">
                              {row.registrar?.locked == null ? '—' : row.registrar.locked ? <Lock className="h-4 w-4 text-emerald-500" aria-label="Locked" /> : <Unlock className="h-4 w-4 text-amber-500" aria-label="Unlocked" />}
                            </td>
                            <td className="px-4 py-3 text-text-secondary-v4">{row.registrar?.privacy == null ? '—' : row.registrar.privacy ? 'On' : 'Off'}</td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {row.renewal_paise ? formatPaise(row.renewal_paise) : '—'}
                              {row.auto_renew != null ? <span className="block text-xs text-text-muted-v4">{row.auto_renew ? 'Auto billing' : 'Manual'}</span> : null}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-2">
                                {row.manageable !== false && row.lifecycle === 'renew_failed' ? (
                                  <button type="button" disabled={busy} onClick={() => void act('retry-renewal', { serviceId: row.id, years: 1 })} className="v4-btn-primary px-3 py-1.5 text-xs disabled:opacity-50">Retry renewal</button>
                                ) : null}
                                {row.manageable !== false && row.lifecycle === 'pending_registration' && ['failed', 'pending', 'staff'].includes(String(row.registrar?.status || '')) ? (
                                  <button type="button" disabled={busy} onClick={() => void act('retry-register', { serviceId: row.id })} className="v4-btn-primary px-3 py-1.5 text-xs disabled:opacity-50">Retry registration</button>
                                ) : null}
                                <button type="button" onClick={() => open(row.id)} className="v4-btn-secondary px-3 py-1.5 text-xs">Manage</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {visible.length === 0 ? <tr><td colSpan={8} className="px-4 py-8 text-center text-text-muted-v4">No domains match your filters.</td></tr> : null}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : null}
        </>
      )}
    </ProductConsole>
  );
}

function ActivityList({ items, showDomain = false }: { items: Activity[]; showDomain?: boolean }) {
  if (!items.length) return <p className="mt-2 text-sm text-text-muted-v4">No activity yet.</p>;
  return (
    <ul className="mt-2 divide-y divide-hairline">
      {items.map((item) => (
        <li key={item.id} className="py-2.5 text-sm">
          <p className="text-text-primary-v4">
            {operationLabel(item.operation)}
            {showDomain ? <span className="text-text-secondary-v4"> · {item.domain}</span> : null}
            {item.status === 'failed' ? <span className="ml-2 text-xs text-red-500">Failed</span> : null}
          </p>
          <p className="text-xs text-text-muted-v4">
            {item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : ''}
            {item.actor && item.actor !== 'customer' ? ` · ${item.actor === 'api' ? 'via API' : item.actor === 'staff' ? 'by support' : 'automatic'}` : ''}
            {(item.status === 'failed' || item.status === 'rejected' || item.operation === 'drift') && item.response_detail ? ` · ${item.response_detail}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}
