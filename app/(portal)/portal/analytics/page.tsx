'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleDisclosure, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { useAccountLicense } from '@/components/console/useAccountLicense';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { DeskBarChart } from '@/components/portal/DeskBarChart';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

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

const PERIODS = [
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
  { hours: 720, label: '30 days' },
] as const;

export default function PortalAnalyticsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [queryError, setQueryError] = useState('');
  const [hours, setHours] = useState(24);
  const [funnel, setFunnel] = useState('');
  const [writeKeyOnce, setWriteKeyOnce] = useState('');
  const [rename, setRename] = useState('');
  const [msg, setMsg] = useState('');
  const [listError, setListError] = useState('');
  const [entitled, setEntitled] = useState(true);
  const [posthogConnected, setPosthogConnected] = useState(false);
  const [plausibleConnected, setPlausibleConnected] = useState(false);
  const license = useAccountLicense('analytics');

  const load = useCallback(async () => {
    const connectorsRes = await fetch('/api/platform/connectors?family=analytics', { cache: 'no-store' });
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

    const res = await fetch('/api/v1/analytics/sites', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSites([]);
      setSelected('');
      setSummary(null);
      setEntitled(res.status !== 401 && res.status !== 403);
      setListError(
        typeof json.error === 'string'
          ? json.error
          : json.error?.message ||
            (res.status === 403
              ? 'Analytics opens after the analytics entitlement is on the account.'
              : 'Analytics sites could not be loaded.')
      );
      return;
    }
    setEntitled(true);
    setListError('');
    const rows = (json.data?.sites || []) as Site[];
    setSites(rows);
    setSelected((current) => (current && rows.some((site) => site.id === current) ? current : rows[0]?.id || ''));
  }, []);

  const loadQuery = useCallback(async () => {
    if (!selected) {
      setSummary(null);
      return;
    }
    setQueryError('');
    const funnelQuery = funnel.split(',').map((step) => step.trim()).filter(Boolean);
    const funnelParam = funnelQuery.length >= 2 ? `&funnel=${encodeURIComponent(funnelQuery.join(','))}` : '';
    try {
      const r = await fetch(`/api/v1/analytics/query?site_id=${selected}&since_hours=${hours}${funnelParam}`, {
        cache: 'no-store',
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSummary(null);
        setQueryError(typeof j.error === 'string' ? j.error : j.error?.message || 'Analytics counts could not be loaded.');
        return;
      }
      setSummary(j.data || null);
    } catch {
      setSummary(null);
      setQueryError('Analytics counts could not be loaded.');
    }
  }, [selected, hours, funnel]);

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
    const res = await fetch('/api/v1/analytics/sites', {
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
      return;
    }
    setMsg(json.error?.message || json.error || 'Could not create the site');
  }

  const selectedSite = sites.find((site) => site.id === selected) || null;

  async function patchSite(patch: Record<string, unknown>) {
    if (!selected) return;
    setMsg('');
    const res = await fetch('/api/v1/analytics/sites', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selected, ...patch }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not update the site');
      return;
    }
    await load();
  }

  async function deleteSite() {
    if (!selected) return;
    setMsg('');
    const res = await fetch(`/api/v1/analytics/sites?id=${encodeURIComponent(selected)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Could not delete the site');
      return;
    }
    setSelected('');
    setSummary(null);
    await load();
  }

  return (
    <ProductConsole
      deskId="analytics"
      license={license === undefined ? undefined : license}
      metrics={[
        { label: 'Sites', value: sites.length },
        { label: 'Events', value: summary ? summary.eventCount : '—' },
        { label: 'Pageviews', value: summary ? summary.pageviews : '—' },
        { label: 'Visitors', value: summary ? summary.uniqueVisitors : '—' },
      ]}
      actions={<Link href="/portal/console" className="console-btn">Operations console</Link>}
    >
      <ProviderStatusBanner
        connected={entitled && !listError}
        provider="VaultAnalytics"
        detail="First-party sites, write keys, and stored event counts run on this deployment."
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
        <HonestMeter label="Sites" value={sites.length} />
        <HonestMeter label="Events" value={summary ? summary.eventCount : null} />
        <HonestMeter label="Pageviews" value={summary ? summary.pageviews : null} />
        <HonestMeter label="Visitors" value={summary ? summary.uniqueVisitors : null} />
      </div>
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      {listError ? <p className="text-sm text-bad">{listError}</p> : null}
      {writeKeyOnce ? (
        <div className="space-y-2 rounded border border-hairline bg-muted/20 p-3">
          <p className="break-all font-mono text-xs">Write key (save once): {writeKeyOnce}</p>
          <pre className="overflow-x-auto whitespace-pre-wrap text-[11px]">{`<script src="/vaultanalytics.js" data-write-key="${writeKeyOnce}" data-endpoint="/api/v1/analytics/ingest"></script>`}</pre>
        </div>
      ) : null}

      {!entitled ? (
        <ConsoleEmpty
          title="Analytics is not entitled on this account"
          hint="This desk opens after the analytics entitlement is recorded on the account."
        />
      ) : (
        <>
          <ConsoleDisclosure title="Add a site" defaultOpen={sites.length === 0}>
            <form onSubmit={onCreate} className="flex flex-wrap gap-2">
              <input name="name" required placeholder="Site name" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
              <input name="domain" placeholder="domain" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
              <ConsoleBtn type="submit" variant="primary">
                New site
              </ConsoleBtn>
            </form>
          </ConsoleDisclosure>

          {listError ? null : sites.length === 0 ? (
            <ConsoleEmpty title="No analytics sites yet" hint="Create a site to mint a write key. Empty totals mean no stored events." />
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
                {queryError ? <p className="text-sm text-error">{queryError}</p> : null}
                {summary ? (
                  <div className="space-y-3">
                    <p className="text-text-muted-v4">
                      Last {summary.sinceHours}h
                      {summary.retentionHours && summary.retentionHours < hours ? ` · license window ${summary.retentionHours}h` : ''}
                    </p>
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
                ) : (
                  <p className="text-text-muted-v4">Select a site to load stored counts.</p>
                )}
                <ConsoleDisclosure title="Funnel">
                  <input
                    value={funnel}
                    onChange={(e) => setFunnel(e.target.value)}
                    placeholder="Funnel steps, comma separated: /, /pricing, /checkout"
                    className="w-full rounded border border-hairline bg-background px-3 py-2 text-sm"
                  />
                  {summary?.funnel?.steps?.length ? (
                    <div className="space-y-1">
                      {summary.funnel.steps.map((step) => (
                        <p key={step.step} className="flex justify-between text-[12px]"><span className="font-mono">{step.step}</span><span>{step.visitors}</span></p>
                      ))}
                    </div>
                  ) : null}
                </ConsoleDisclosure>
                {selectedSite ? (
                  <ConsoleDisclosure title="Manage site">
                    <p className="font-mono text-[11px] text-text-muted-v4">
                      {selectedSite.domain || '—'} · {selectedSite.write_key_prefix}… {selectedSite.is_active === false ? '· disabled' : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={rename}
                        onChange={(e) => setRename(e.target.value)}
                        placeholder={selectedSite.name}
                        className="rounded border border-hairline bg-background px-3 py-2 text-sm"
                      />
                      <ConsoleBtn type="button" onClick={() => void patchSite({ name: rename || selectedSite.name })}>
                        Rename
                      </ConsoleBtn>
                      <ConsoleBtn
                        type="button"
                        onClick={() => void patchSite({ is_active: selectedSite.is_active === false })}
                      >
                        {selectedSite.is_active === false ? 'Enable' : 'Disable'}
                      </ConsoleBtn>
                      <ConsoleBtn type="button" onClick={() => void deleteSite()}>
                        Delete
                      </ConsoleBtn>
                    </div>
                  </ConsoleDisclosure>
                ) : null}
              </div>
            </div>
          )}
        </>
      )}
    </ProductConsole>
  );
}
