'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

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

export default function AdminAnalyticsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSites = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/v1/analytics/sites');
    const json = await res.json();
    const rows = json.data?.sites || json.sites || [];
    setSites(rows);
    if (!selected && rows[0]) setSelected(rows[0].id);
    setLoading(false);
  }, [selected]);

  useEffect(() => {
    loadSites();
  }, [loadSites]);

  useEffect(() => {
    if (!selected) {
      setSummary(null);
      return;
    }
    (async () => {
      const res = await fetch(`/api/v1/analytics/query?site_id=${selected}&since_hours=24`);
      const json = await res.json();
      if (res.ok) setSummary(json.data || json);
      else setSummary(null);
    })();
  }, [selected]);

  async function createSite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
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
    e.currentTarget.reset();
    await loadSites();
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-lg font-semibold">VaultAnalytics</h1>
        <p className="text-xs text-muted-foreground mt-1">
          First-party product analytics. Mixpanel is a competitor and is not integrated. Empty counts mean no events yet.
        </p>
        <Link href="/vaulthost/kb/vaultanalytics-first-party" className="text-xs text-signal underline">
          KB guide →
        </Link>
      </div>

      {msg && <p className="text-xs font-mono text-amber-400 break-all">{msg}</p>}

      <form onSubmit={createSite} className="grid sm:grid-cols-3 gap-2 rounded border border-border p-3">
        <input name="name" required placeholder="Site name" className="rounded border border-border bg-background px-2 py-1.5 text-sm" />
        <input name="domain" placeholder="domain.com (optional)" className="rounded border border-border bg-background px-2 py-1.5 text-sm" />
        <button type="submit" className="rounded bg-signal px-3 py-1.5 text-sm font-semibold text-black">
          Create site
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !sites.length ? (
        <p className="text-sm text-muted-foreground rounded border border-dashed p-8 text-center">
          No analytics sites yet — create one to mint a write key.
        </p>
      ) : (
        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
          <div className="rounded border border-border divide-y divide-border">
            {sites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelected(s.id)}
                className={`w-full text-left px-3 py-2 text-sm ${selected === s.id ? 'bg-muted' : ''}`}
              >
                <div className="font-medium">{s.name}</div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  {s.domain || '—'} · key {s.write_key_prefix}…
                </div>
              </button>
            ))}
          </div>
          <div className="rounded border border-border p-4 space-y-3">
            {summary ? (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Events ({summary.sinceHours}h)</p>
                    <p className="text-xl font-semibold">{summary.eventCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Pageviews</p>
                    <p className="text-xl font-semibold">{summary.pageviews}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground">Visitors</p>
                    <p className="text-xl font-semibold">{summary.uniqueVisitors}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold mb-1">Top paths</p>
                  {!summary.topPaths.length && (
                    <p className="text-xs text-muted-foreground">No paths yet — POST to /api/v1/analytics/ingest</p>
                  )}
                  <ul className="text-xs font-mono space-y-1">
                    {summary.topPaths.map((p) => (
                      <li key={p.path} className="flex justify-between gap-2">
                        <span className="truncate">{p.path}</span>
                        <span>{p.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Select a site</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
