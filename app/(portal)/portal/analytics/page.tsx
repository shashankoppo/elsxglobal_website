'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProductConsole } from '@/components/console/ProductConsole';
import { ConsoleBtn, ConsoleEmpty } from '@/components/console/ConsoleKit';
import { useAccountLicense } from '@/components/console/useAccountLicense';

type Site = { id: string; name: string; domain: string | null; write_key_prefix: string; is_active?: boolean };
type Summary = { eventCount: number; pageviews: number; uniqueVisitors: number; sinceHours: number };

export default function PortalAnalyticsPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [selected, setSelected] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [writeKeyOnce, setWriteKeyOnce] = useState('');
  const [rename, setRename] = useState('');
  const [msg, setMsg] = useState('');
  const license = useAccountLicense('analytics');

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
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          setSummary(null);
          return;
        }
        setSummary(j.data || null);
      })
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
        { label: 'Events 24h', value: summary ? summary.eventCount : '—' },
        { label: 'Pageviews', value: summary ? summary.pageviews : '—' },
        { label: 'Visitors', value: summary ? summary.uniqueVisitors : '—' },
      ]}
    >
      <form onSubmit={onCreate} className="flex flex-wrap gap-2">
        <input name="name" required placeholder="Site name" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
        <input name="domain" placeholder="domain" className="rounded border border-hairline bg-background px-3 py-2 text-sm" />
        <ConsoleBtn type="submit" variant="primary">
          New site
        </ConsoleBtn>
      </form>
      {msg ? <p className="text-sm text-bad">{msg}</p> : null}
      {writeKeyOnce ? (
        <div className="space-y-2 rounded border border-hairline bg-muted/20 p-3">
          <p className="break-all font-mono text-xs">Write key (save once): {writeKeyOnce}</p>
          <pre className="overflow-x-auto whitespace-pre-wrap text-[11px]">{`<script src="/vaultanalytics.js" data-write-key="${writeKeyOnce}" data-endpoint="/api/v1/analytics/ingest"></script>`}</pre>
        </div>
      ) : null}

      {sites.length === 0 ? (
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
                  <p className="font-mono text-[11px] text-text-muted-v4">
                    {site.domain || '—'} · {site.write_key_prefix}… {site.is_active === false ? '· disabled' : ''}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <div className="space-y-3 rounded border border-hairline p-4 text-sm text-text-muted-v4">
            {summary
              ? `Last ${summary.sinceHours}h · ${summary.eventCount} events · ${summary.pageviews} pageviews · ${summary.uniqueVisitors} visitors`
              : 'Select a site to load stored counts.'}
            {selectedSite ? (
              <div className="space-y-2">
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
              </div>
            ) : null}
          </div>
        </div>
      )}
    </ProductConsole>
  );
}
