'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { useAccountLicense } from '@/components/console/useAccountLicense';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { CONTACT } from '@/lib/contact';

const DESK_WORKFLOW_ID = 'analytics';

type Site = { id: string; name: string; domain: string | null; write_key_prefix: string; is_active?: boolean };
type Summary = {
  eventCount: number;
  pageviews: number;
  uniqueVisitors: number;
  sinceHours: number;
  retentionHours?: number;
  topPaths?: Array<{ path: string; count: number }>;
  funnel?: { steps: Array<{ step: string; visitors: number }> };
};

type Leaf = 'sites' | 'query' | 'funnel' | 'install' | 'settings';

const PERIODS = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
] as const;

const LEAVES: Array<{ id: Leaf; label: string; href: string }> = [
  { id: 'sites', label: 'Sites', href: '/portal/analytics' },
  { id: 'query', label: 'Query', href: '/portal/analytics/query' },
  { id: 'funnel', label: 'Funnel', href: '/portal/analytics/funnel' },
  { id: 'install', label: 'Install', href: '/portal/analytics/install' },
  { id: 'settings', label: 'Settings', href: '/portal/analytics/settings' },
];

function leafFromPath(pathname: string, explicit?: string): Leaf {
  const raw = (explicit || pathname.replace(/^\/portal\/analytics\/?/, '') || 'sites').split('/')[0];
  if (raw === 'overview') return 'sites';
  if (raw === 'query' || raw === 'traffic' || raw === 'events') return 'query';
  if (raw === 'funnel') return 'funnel';
  if (raw === 'install' || raw === 'snippet') return 'install';
  if (raw === 'settings' || raw === 'manage') return 'settings';
  if (raw === 'alerts') return 'sites';
  return 'sites';
}

async function fetchDesk(path: string, init?: RequestInit) {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 30_000);
  try {
    return await fetch(path, { ...init, cache: 'no-store', signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function apiMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function AnalyticsDesk({ initialLeaf }: { initialLeaf?: string }) {
  const pathname = usePathname() || '/portal/analytics';
  const router = useRouter();
  const leaf = leafFromPath(pathname, initialLeaf);
  const unknownLeaf = Boolean(
    initialLeaf &&
      !['sites', 'overview', 'query', 'traffic', 'events', 'funnel', 'install', 'snippet', 'settings', 'manage', 'alerts'].includes(
        initialLeaf
      )
  );

  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [queryError, setQueryError] = useState('');
  const [hours, setHours] = useState(24);
  const [funnel, setFunnel] = useState('');
  const [appliedFunnel, setAppliedFunnel] = useState('');
  const [writeKeyOnce, setWriteKeyOnce] = useState('');
  const [rename, setRename] = useState('');
  const [msg, setMsg] = useState('');
  const [listError, setListError] = useState('');
  const [entitled, setEntitled] = useState(true);
  const [listLoading, setListLoading] = useState(true);
  const [queryLoading, setQueryLoading] = useState(false);
  const [posthogConnected, setPosthogConnected] = useState(false);
  const [plausibleConnected, setPlausibleConnected] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const license = useAccountLicense('analytics');

  const load = useCallback(async () => {
    setListLoading(true);
    const connectorsRes = await fetchDesk('/api/platform/connectors?family=analytics');
    const connectorsJson = connectorsRes.ok ? await connectorsRes.json().catch(() => ({})) : {};
    const connectors = Array.isArray(connectorsJson?.data?.connectors)
      ? connectorsJson.data.connectors
      : Array.isArray(connectorsJson?.connectors)
        ? connectorsJson.connectors
        : [];
    const posthogKey = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
    const plausibleDomain = Boolean(process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN);
    const posthogRow = connectors.find((row: { id?: string }) => row.id === 'posthog');
    const plausibleRow = connectors.find((row: { id?: string }) => row.id === 'plausible');
    setPosthogConnected(posthogKey && posthogRow?.status !== 'missing');
    setPlausibleConnected(plausibleDomain && plausibleRow?.status !== 'missing');

    try {
      const res = await fetchDesk('/api/v1/analytics/sites');
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setSites([]);
        setSelected('');
        setSummary(null);
        setEntitled(true);
        setListError('Sign in required to load analytics sites.');
        return;
      }
      if (!res.ok) {
        setSites([]);
        setSelected('');
        setSummary(null);
        setEntitled(res.status !== 402 && res.status !== 403);
        setListError(
          apiMessage(
            json,
            res.status === 402 || res.status === 403
              ? 'Analytics opens after the analytics entitlement is on the account.'
              : 'Analytics sites could not be loaded.'
          )
        );
        return;
      }
      setEntitled(true);
      setListError('');
      const rows = (json.data?.sites || []) as Site[];
      setSites(rows);
      setSelected((current) => (current && rows.some((site) => site.id === current) ? current : rows[0]?.id || ''));
    } catch {
      setSites([]);
      setSelected('');
      setSummary(null);
      setListError('Analytics sites could not be loaded.');
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadQuery = useCallback(async () => {
    if (!selected) {
      setSummary(null);
      setQueryLoading(false);
      return;
    }
    setQueryLoading(true);
    setQueryError('');
    const funnelQuery = appliedFunnel.split(',').map((step) => step.trim()).filter(Boolean);
    const funnelParam = funnelQuery.length >= 2 ? `&funnel=${encodeURIComponent(funnelQuery.join(','))}` : '';
    try {
      const r = await fetchDesk(`/api/v1/analytics/query?site_id=${selected}&since_hours=${hours}${funnelParam}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSummary(null);
        setQueryError(apiMessage(j, 'Analytics counts could not be loaded.'));
        return;
      }
      setSummary(j.data || null);
    } catch {
      setSummary(null);
      setQueryError('Analytics counts could not be loaded.');
    } finally {
      setQueryLoading(false);
    }
  }, [selected, hours, appliedFunnel]);

  useDeskSync({
    path: '/portal/analytics',
    onRemoteChange: () => {
      void load();
      void loadQuery();
    },
  });

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadQuery();
  }, [loadQuery]);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetchDesk('/api/v1/analytics/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), domain: fd.get('domain') }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg('');
      setWriteKeyOnce(json.data?.write_key || '');
      e.currentTarget.reset();
      await load();
      router.push('/portal/analytics/install');
      return;
    }
    setMsg(apiMessage(json, 'Could not create the site'));
  }

  const selectedSite = sites.find((site) => site.id === selected) || null;

  async function patchSite(patch: Record<string, unknown>) {
    if (!selected) return;
    setMsg('');
    const res = await fetchDesk('/api/v1/analytics/sites', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selected, ...patch }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(apiMessage(json, 'Could not update the site'));
      return;
    }
    setRename('');
    await load();
  }

  async function deleteSite() {
    if (!selected) return;
    setMsg('');
    const res = await fetchDesk(`/api/v1/analytics/sites?id=${encodeURIComponent(selected)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(apiMessage(json, 'Could not delete the site'));
      return;
    }
    setConfirmDelete(false);
    setSelected('');
    setSummary(null);
    await load();
  }

  const metrics = useMemo(
    () => [
      { label: 'Sites', value: listLoading || listError ? '—' : sites.length },
      { label: 'Events', value: summary && !queryLoading ? summary.eventCount : '—' },
      { label: 'Pageviews', value: summary && !queryLoading ? summary.pageviews : '—' },
      { label: 'Visitors', value: summary && !queryLoading ? summary.uniqueVisitors : '—' },
    ],
    [listLoading, listError, sites.length, summary, queryLoading]
  );

  return (
    <ProductConsole
      deskId="analytics"
      license={license === undefined ? undefined : license}
      metrics={metrics}
      actions={
        <div className="flex flex-wrap gap-2">
          <ConsoleBtn
            onClick={() => {
              void load();
              void loadQuery();
            }}
            disabled={listLoading || queryLoading}
          >
            {listLoading || queryLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </ConsoleBtn>
          <Link href="/portal/notifications/alerts" className="console-btn">
            Alert rules
          </Link>
        </div>
      }
    >
      <ProviderStatusBanner
        connected={entitled && !listError && !listLoading}
        provider="VaultAnalytics"
        detail="First-party sites, write keys, and stored event counts run on this deployment. Empty totals mean no stored events."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <ProviderStatusBanner
        connected={posthogConnected}
        provider="PostHog"
        detail="PostHog is a partial connector. First-party VaultAnalytics still records sites and queries stored events."
      />
      <ProviderStatusBanner
        connected={plausibleConnected}
        provider="Plausible"
        detail="Plausible is a partial connector. First-party VaultAnalytics still records sites and queries stored events."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter
          label="Sites"
          value={listLoading || listError ? null : sites.length}
          unavailable={listLoading ? 'Loading stored sites' : 'Unavailable'}
        />
        <HonestMeter
          label="Events"
          value={summary && !queryLoading ? summary.eventCount : null}
          unavailable={queryLoading || listLoading ? 'Loading stored counts' : entitled ? 'Unavailable' : 'Not entitled'}
        />
        <HonestMeter
          label="Pageviews"
          value={summary && !queryLoading ? summary.pageviews : null}
          unavailable={queryLoading || listLoading ? 'Loading stored counts' : entitled ? 'Unavailable' : 'Not entitled'}
        />
        <HonestMeter
          label="Visitors"
          value={summary && !queryLoading ? summary.uniqueVisitors : null}
          unavailable={queryLoading || listLoading ? 'Loading stored counts' : entitled ? 'Unavailable' : 'Not entitled'}
        />
      </div>

      <ConsoleTabs
        items={LEAVES.map((item) => ({
          href: item.href,
          label: item.label,
          active: leaf === item.id,
        }))}
      />

      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      {listError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          <p>{listError}</p>
          <ConsoleBtn className="mt-2" onClick={() => void load()}>
            Retry
          </ConsoleBtn>
        </div>
      ) : null}
      {writeKeyOnce ? (
        <div className="space-y-2 rounded border border-hairline bg-muted/20 p-3">
          <p className="break-all font-mono text-xs">Write key (save once): {writeKeyOnce}</p>
          <pre className="overflow-x-auto whitespace-pre-wrap text-[11px]">{`<script src="/vaultanalytics.js" data-write-key="${writeKeyOnce}" data-endpoint="/api/v1/analytics/ingest"></script>`}</pre>
        </div>
      ) : null}

      {unknownLeaf ? (
        <ConsoleEmpty title="Unknown analytics leaf" hint="Open Sites, Query, Funnel, Install, or Settings." />
      ) : null}

      {initialLeaf === 'alerts' ? (
        <ConsoleEmpty
          title="Alert rules live on Notifications"
          hint="This analytics desk stores sites and event counts. Threshold rules evaluate stored usage and inbox rows on the alerts leaf."
          action={
            <Link href="/portal/notifications/alerts" className="text-signal underline">
              Open alert rules
            </Link>
          }
        />
      ) : null}

      {listLoading ? (
        <p className="inline-flex items-center gap-2 text-sm text-text-muted-v4">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading analytics sites…
        </p>
      ) : null}

      {!listLoading && !entitled ? (
        <ConsoleEmpty
          title="Analytics is not entitled on this account"
          hint="This desk opens after the analytics entitlement is recorded on the account."
        />
      ) : null}

      {!listLoading && entitled && !listError && !unknownLeaf && initialLeaf !== 'alerts' ? (
        <>
          {leaf === 'sites' ? (
            <div className="space-y-3">
              <form onSubmit={onCreate} className="flex flex-wrap gap-2">
                <input name="name" required placeholder="Site name" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
                <input name="domain" placeholder="domain" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
                <ConsoleBtn type="submit" variant="primary">
                  New site
                </ConsoleBtn>
              </form>
              {sites.length === 0 ? (
                <ConsoleEmpty title="No analytics sites yet" hint="Create a site to mint a write key. Empty totals mean no stored events." />
              ) : (
                <ul className="divide-y divide-hairline rounded border border-hairline">
                  {sites.map((site) => (
                    <li key={site.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <button type="button" onClick={() => setSelected(site.id)} className="text-left text-sm">
                        <p className={`font-medium ${selected === site.id ? 'text-signal' : ''}`}>{site.name}</p>
                        <p className="text-[11px] text-text-muted-v4">
                          {site.domain || 'No domain'} {site.is_active === false ? '· disabled' : ''} · {site.write_key_prefix}…
                        </p>
                      </button>
                      <Link href="/portal/analytics/query" className="text-xs text-signal underline" onClick={() => setSelected(site.id)}>
                        Open query
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {leaf === 'query' || leaf === 'funnel' ? (
            sites.length === 0 ? (
              <ConsoleEmpty
                title="No analytics sites yet"
                hint="Create a site before querying stored events."
                action={
                  <Link href="/portal/analytics" className="text-signal underline">
                    Create a site
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,16rem)_1fr]">
                <ul className="divide-y divide-hairline rounded border border-hairline">
                  {sites.map((site) => (
                    <li key={site.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(site.id)}
                        className={`w-full px-3 py-2 text-left text-sm ${selected === site.id ? 'bg-muted/40' : ''}`}
                      >
                        <p className="font-medium">{site.name}</p>
                        <p className="text-[11px] text-text-muted-v4">
                          {site.domain || 'No domain'} {site.is_active === false ? '· disabled' : ''}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="space-y-3 rounded border border-hairline p-4 text-sm">
                  <div className="flex flex-wrap gap-2">
                    {PERIODS.map((period) => (
                      <button
                        key={period.hours}
                        type="button"
                        onClick={() => setHours(period.hours)}
                        className={`rounded border px-2 py-1 text-[12px] ${hours === period.hours ? 'border-signal text-signal' : 'border-hairline text-text-secondary-v4'}`}
                      >
                        {period.label}
                      </button>
                    ))}
                  </div>
                  {queryLoading ? (
                    <p className="inline-flex items-center gap-2 text-text-muted-v4">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading stored counts…
                    </p>
                  ) : null}
                  {queryError ? (
                    <div className="text-sm text-error">
                      <p>{queryError}</p>
                      <ConsoleBtn className="mt-2" onClick={() => void loadQuery()}>
                        Retry query
                      </ConsoleBtn>
                    </div>
                  ) : null}
                  {!queryLoading && summary ? (
                    <div className="space-y-3">
                      <p className="text-text-muted-v4">
                        Last {summary.sinceHours}h
                        {summary.retentionHours && summary.retentionHours < hours ? ` · license window ${summary.retentionHours}h` : ''}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <HonestMeter label="Events" value={summary.eventCount} />
                        <HonestMeter label="Pageviews" value={summary.pageviews} />
                        <HonestMeter label="Visitors" value={summary.uniqueVisitors} />
                      </div>
                      {summary.eventCount === 0 ? (
                        <ConsoleEmpty title="No stored events in this window" hint="Install the write-key snippet on the site. Empty counts are real zeros." />
                      ) : (
                        <DeskBarChart
                          title="Top paths"
                          points={(summary.topPaths || []).map((row) => ({ t: row.path, value: row.count }))}
                          emptyHint="Events arrived without a stored path."
                        />
                      )}
                    </div>
                  ) : null}
                  {!queryLoading && !summary && !queryError ? (
                    <p className="text-text-muted-v4">Select a site to load stored counts.</p>
                  ) : null}
                  {leaf === 'funnel' ? (
                    <div className="space-y-2">
                      <label className="block text-xs text-text-muted-v4">
                        Funnel steps, comma separated
                        <input
                          value={funnel}
                          onChange={(e) => setFunnel(e.target.value)}
                          placeholder="/, /pricing, /checkout"
                          className="mt-1 w-full rounded border border-hairline bg-background px-3 py-2 text-sm"
                        />
                      </label>
                      <ConsoleBtn
                        type="button"
                        onClick={() => setAppliedFunnel(funnel)}
                        disabled={funnel.split(',').map((step) => step.trim()).filter(Boolean).length < 2}
                      >
                        Run funnel
                      </ConsoleBtn>
                      {appliedFunnel && summary?.funnel?.steps?.length ? (
                        <div className="space-y-1">
                          {summary.funnel.steps.map((step) => (
                            <p key={step.step} className="flex justify-between text-[12px]">
                              <span className="font-mono">{step.step}</span>
                              <span>{step.visitors}</span>
                            </p>
                          ))}
                        </div>
                      ) : appliedFunnel && !queryLoading && !queryError ? (
                        <ConsoleEmpty
                          title="No funnel visitors stored"
                          hint="Funnel counts stay empty until stored events match the listed steps. Pro or Business licenses are required."
                        />
                      ) : (
                        <p className="text-xs text-text-muted-v4">Enter at least two paths. Empty stays empty until events are stored.</p>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            )
          ) : null}

          {leaf === 'install' ? (
            <div className="space-y-3 rounded border border-hairline p-4 text-sm">
              {sites.length === 0 ? (
                <ConsoleEmpty title="No site to install" hint="Create a site to mint a write key. The key is shown once." />
              ) : writeKeyOnce ? (
                <p className="text-text-muted-v4">Copy the write key above. It is not stored in the browser after this session.</p>
              ) : (
                <ConsoleEmpty
                  title="Write key is shown once"
                  hint="Create a new site to mint a write key. Existing sites show only the key prefix. Contact support if a key was lost."
                />
              )}
              {selectedSite ? (
                <p className="font-mono text-[11px] text-text-muted-v4">
                  Selected {selectedSite.name} · prefix {selectedSite.write_key_prefix}…
                </p>
              ) : null}
              <p className="text-xs text-text-muted-v4">Questions: {CONTACT.email.support}.</p>
            </div>
          ) : null}

          {leaf === 'settings' ? (
            selectedSite ? (
              <div className="space-y-3 rounded border border-hairline p-4 text-sm">
                <p className="font-mono text-[11px] text-text-muted-v4">
                  {selectedSite.domain || '—'} · {selectedSite.write_key_prefix}… {selectedSite.is_active === false ? '· disabled' : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setConfirmDelete(false);
                    }}
                    className="rounded border border-hairline bg-background px-3 py-2 text-sm"
                  >
                    {sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={rename}
                    onChange={(e) => setRename(e.target.value)}
                    placeholder={selectedSite.name}
                    className="rounded border border-hairline bg-background px-3 py-2 text-sm"
                  />
                  <ConsoleBtn type="button" onClick={() => void patchSite({ name: rename || selectedSite.name })}>
                    Rename
                  </ConsoleBtn>
                  <ConsoleBtn type="button" onClick={() => void patchSite({ is_active: selectedSite.is_active === false })}>
                    {selectedSite.is_active === false ? 'Enable' : 'Disable'}
                  </ConsoleBtn>
                  {confirmDelete ? (
                    <>
                      <ConsoleBtn type="button" variant="danger" onClick={() => void deleteSite()}>
                        Confirm delete
                      </ConsoleBtn>
                      <ConsoleBtn type="button" onClick={() => setConfirmDelete(false)}>
                        Cancel
                      </ConsoleBtn>
                    </>
                  ) : (
                    <ConsoleBtn type="button" onClick={() => setConfirmDelete(true)}>
                      Delete
                    </ConsoleBtn>
                  )}
                </div>
              </div>
            ) : (
              <ConsoleEmpty title="No site selected" hint="Create a site before changing analytics settings." />
            )
          ) : null}
        </>
      ) : null}
    </ProductConsole>
  );
}
