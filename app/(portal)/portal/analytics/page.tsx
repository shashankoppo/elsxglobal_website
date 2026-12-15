'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

type Site = { id: string; name: string; domain: string | null; write_key_prefix: string };
type Summary = { eventCount: number; pageviews: number; uniqueVisitors: number; sinceHours: number };

export default function PortalAnalyticsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [writeKeyOnce, setWriteKeyOnce] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/analytics/sites');
    const json = await res.json();
    const rows = json.data?.sites || [];
    setSites(rows);
    if (rows[0] && !selected) setSelected(rows[0].id);
  }, [selected]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    fetch(`/api/v1/analytics/query?site_id=${selected}&since_hours=24`)
      .then((r) => r.json())
      .then((j) => setSummary(j.data || null))
      .catch(() => setSummary(null));
  }, [selected]);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch('/api/v1/analytics/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), domain: fd.get('domain') }),
    });
    const json = await res.json();
    if (res.ok) {
      setWriteKeyOnce(json.data?.write_key || '');
      e.currentTarget.reset();
      await load();
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-4">
      <h1 className="text-xl font-semibold">VaultAnalytics</h1>
      <p className="text-sm text-muted-foreground">
        First-party analytics for your sites. Not Mixpanel. See{' '}
        <Link className="text-signal underline" href="/vaulthost/kb/vaultanalytics-first-party">
          the guide
        </Link>
        .
      </p>

      <form onSubmit={onCreate} className="flex flex-wrap gap-2">
        <input name="name" required placeholder="Site name" className="rounded border px-2 py-1.5 text-sm" />
        <input name="domain" placeholder="domain" className="rounded border px-2 py-1.5 text-sm" />
        <button type="submit" className="rounded bg-signal text-black px-3 py-1.5 text-sm font-semibold">
          New site
        </button>
      </form>
      {writeKeyOnce && (
        <p className="text-xs font-mono break-all bg-muted p-2 rounded">Write key (save once): {writeKeyOnce}</p>
      )}

      <select
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="rounded border px-2 py-1.5 text-sm w-full"
      >
        {!sites.length && <option value="">No sites</option>}
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      {summary && (
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded border p-3">
            <p className="text-[10px] uppercase text-muted-foreground">Events</p>
            <p className="text-lg font-semibold">{summary.eventCount}</p>
          </div>
          <div className="rounded border p-3">
            <p className="text-[10px] uppercase text-muted-foreground">Pageviews</p>
            <p className="text-lg font-semibold">{summary.pageviews}</p>
          </div>
          <div className="rounded border p-3">
            <p className="text-[10px] uppercase text-muted-foreground">Visitors</p>
            <p className="text-lg font-semibold">{summary.uniqueVisitors}</p>
          </div>
        </div>
      )}
    </div>
  );
}
