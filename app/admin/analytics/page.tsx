'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AutoToolbar, DeskPager, btn, ctl, downloadCsv, useAutoDesk } from '../components/desk-kit';
import { rowsToCsv } from '@/lib/admin/deskFilters';
import { AdminProductHeader } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip } from '@/components/console/ConsoleKit';

type Site = {
  id: string;
  name: string;
  domain: string | null;
  write_key_prefix: string;
  is_active: boolean;
  created_at: string;
};

type Summary = {
  eventCount: number;
  pageviews: number;
  uniqueVisitors: number;
  topPaths: Array<{ path: string; count: number }>;
  sinceHours: number;
};

const RANGES: Array<[number, string]> = [[24, 'Last 24 hours'], [168, 'Last 7 days'], [720, 'Last 30 days'], [2160, 'Last 90 days'], [8760, 'Last 12 months']];

export default function AdminAnalyticsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [hours, setHours] = useState(168);
  const [tick, setTick] = useState(0);
  const [pathQuery, setPathQuery] = useState('');
  const desk = useAutoDesk(sites, 'analytics-sites');

  const loadSites = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/v1/analytics/sites');
    const json = await res.json();
    const rows = json.data?.sites || json.sites || [];
    setSites(rows);
    if (!res.ok) setMsg(json.error?.message || json.error || 'Could not load analytics sites');
    if (!selected && rows[0]) setSelected(rows[0].id);
    setLoading(false);
  }, [selected, hours, tick]);

  useEffect(() => {
    loadSites();
  }, [loadSites]);

  useEffect(() => {
    if (!selected) {
      setSummary(null);
      return;
    }
    (async () => {
      const res = await fetch(`/api/v1/analytics/query?site_id=${selected}&since_hours=${hours}`);
      const json = await res.json();
      if (res.ok) {
        setSummary(json.data || json);
        setMsg('');
      } else {
        setSummary(null);
        setMsg(json.error?.message || json.error || 'Could not load stored analytics counts');
      }
    })();
  }, [selected]);

  async function createSite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const res = await fetch('/api/v1/analytics/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), domain: fd.get('domain') }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || json.error || 'Create failed');
      return;
    }
    setMsg(`Created. Write key (once): ${json.data?.write_key || json.write_key}`);
    form.reset();
    await loadSites();
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <AdminProductHeader
        title="VaultAnalytics"
        description="First-party product analytics. Empty counts mean no events yet."
      />
      <Link href="/vaulthost/kb/vaultanalytics-first-party" className="text-xs text-signal underline">
        Knowledge base
      </Link>

      {msg ? <p className="break-all font-mono text-xs text-warn">{msg}</p> : null}

      <form onSubmit={createSite} className="grid gap-2 rounded border border-hairline p-3 sm:grid-cols-3">
        <input name="name" required placeholder="Site name" className="rounded border border-hairline bg-background px-2 py-1.5 text-sm" />
        <input name="domain" placeholder="domain.com (optional)" className="rounded border border-hairline bg-background px-2 py-1.5 text-sm" />
        <ConsoleBtn type="submit" variant="primary">
          Create site
        </ConsoleBtn>
      </form>

      {loading ? (
        <p className="text-sm text-text-muted-v4">Loading…</p>
      ) : !sites.length ? (
        <ConsoleEmpty title="No analytics sites yet" hint="Create one to mint a write key." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="divide-y divide-hairline rounded border border-hairline">
            <AutoToolbar desk={desk} placeholder="Search sites" />
            {desk.visible.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s.id)}
                className={`w-full px-3 py-2 text-left text-sm ${selected === s.id ? 'bg-muted/40' : ''}`}
              >
                <div className="font-medium">{s.name}</div>
                <div className="font-mono text-[11px] text-text-muted-v4">
                  {s.domain || '—'} · key {s.write_key_prefix}… {s.is_active === false ? '· disabled' : ''}
                </div>
              </button>
            ))}
            <DeskPager desk={desk} />
          </div>
          <div className="space-y-3 rounded border border-hairline p-4">
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Date range" className={ctl} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {RANGES.map(([h, label]) => <option key={h} value={h}>{label}</option>)}
              </select>
              <button type="button" className={btn} onClick={() => setTick((t) => t + 1)}>Refresh</button>
              {summary?.topPaths.length ? <button type="button" className={btn} onClick={() => downloadCsv('analytics-paths', rowsToCsv(summary.topPaths, [{ label: 'path', value: (p) => p.path }, { label: 'count', value: (p) => p.count }]))}>Export paths</button> : null}
            </div>
            {summary ? (
              <>
                <ConsoleStatStrip
                  items={[
                    { label: `Events (${summary.sinceHours >= 48 ? `${Math.round(summary.sinceHours / 24)}d` : `${summary.sinceHours}h`})`, value: summary.eventCount },
                    { label: 'Pageviews', value: summary.pageviews },
                    { label: 'Visitors', value: summary.uniqueVisitors },
                  ]}
                />
                {summary.eventCount >= 5000 ? <p className="text-xs text-warn">Showing the latest 5,000 events in this range.</p> : null}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Top paths</p>
                    <input aria-label="Filter paths" placeholder="Filter paths" className={ctl} value={pathQuery} onChange={(e) => setPathQuery(e.target.value)} />
                  </div>
                  {!summary.topPaths.length ? (
                    <p className="text-xs text-text-muted-v4">No paths yet.</p>
                  ) : null}
                  <ul className="space-y-1 font-mono text-xs">
                    {summary.topPaths.filter((p) => p.path.toLowerCase().includes(pathQuery.trim().toLowerCase())).map((p) => (
                      <li key={p.path} className="flex justify-between gap-2">
                        <span className="truncate">{p.path}</span>
                        <span>{p.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-sm text-text-muted-v4">Select a site</p>
            )}
            {selected ? (
              <div className="flex flex-wrap gap-2 pt-2">
                <ConsoleBtn
                  type="button"
                  onClick={async () => {
                    const site = sites.find((row) => row.id === selected);
                    const res = await fetch('/api/v1/analytics/sites', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: selected, is_active: site?.is_active === false }),
                    });
                    const json = await res.json().catch(() => ({}));
                    setMsg(res.ok ? 'Site status updated.' : json.error?.message || json.error || 'Update failed');
                    if (res.ok) await loadSites();
                  }}
                >
                  Toggle active
                </ConsoleBtn>
                <ConsoleBtn
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Delete this analytics site? Collected events for the site stop resolving.')) return;
                    const res = await fetch(`/api/v1/analytics/sites?id=${encodeURIComponent(selected)}`, { method: 'DELETE' });
                    const json = await res.json().catch(() => ({}));
                    setMsg(res.ok ? 'Site deleted.' : json.error?.message || json.error || 'Delete failed');
                    if (res.ok) {
                      setSelected('');
                      await loadSites();
                    }
                  }}
                >
                  Delete site
                </ConsoleBtn>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
