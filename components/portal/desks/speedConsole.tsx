'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'speed';
const PATH = '/portal/desk/speed';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

export function SpeedConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [minify, setMinify] = useState('off');
  const [compression, setCompression] = useState('off');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setRows([]);
        setError(apiErrorMessage(json, 'Speed settings could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
    } catch {
      setRows([]);
      setError('Speed settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setMinify(meta(selected, 'minify') === 'on' ? 'on' : 'off');
    setCompression(meta(selected, 'compression') === 'on' ? 'on' : 'off');
  }, [selected]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, ...body }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The speed setting request was not saved.'));
      return false;
    }
    await load();
    return true;
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const host = hostname.trim() ? sanitizeHostname(hostname) : null;
    if (hostname.trim() && !host) {
      setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    const ok = await post({ name: safeName, metadata: { hostname: host || '', minify, compression } });
    if (!ok) return;
    setName('');
    setNotice('Speed flags stored. Live minify and optimizer runs are not attached.');
  }

  async function saveFields() {
    if (!selected) return;
    for (const [key, value] of Object.entries({ hostname, minify, compression })) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value } });
      if (!ok) return;
    }
    setNotice('Speed flags saved. These notes do not minify traffic.');
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) setNotice(`Setting ${action}d in inventory.`);
  }

  async function remove() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE', credentials: 'include' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The speed setting was not deleted.'));
      return;
    }
    setNotice('Speed setting deleted. Empty stays empty.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Speed"
        description="Optimization flags recorded for a hostname. Minify, compression, and optimizer runs are stored notes. Live optimization is not available."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/delivery', label: 'delivery' },
          { label: 'Speed' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="edge-cdn"
        detail="No minify runtime is attached. Optimizer run buttons are not available. Cache answers at /c/<policy>/ on the CDN desk remain a separate origin cache."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Settings" value={loading ? null : rows.length} />
        <HonestMeter label="Cache hit rate" value={null} />
        <HonestMeter label="PoPs" value={null} />
        <HonestMeter label="TTFB" value={null} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Single-deployment origin note: cache answers at /c/&lt;policy&gt;/ on the CDN desk. Inventory cacheHitRate and pops are null. A global PoP map is not published.
      </p>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=speed</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-speed" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Minify flag
            <select className={inputClass} value={minify} onChange={(event) => setMinify(event.target.value)}>
              <option value="off">off</option>
              <option value="on">on</option>
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">
            Compression flag
            <select className={inputClass} value={compression} onChange={(event) => setCompression(event.target.value)}>
              <option value="off">off</option>
              <option value="on">on</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Record setting
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter speed settings" />
      {loading ? <p className="text-sm text-text-muted-v4">Loading speed settings…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No speed settings" hint="Record minify and compression flags. Empty is not a live optimizer with a perfect score." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">Minify flag</th>
                  <th className="p-2">Compression flag</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">
                      <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || '—'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'minify') || 'off'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'compression') || 'off'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">Stored flags only. Optimizer runs are not available.</p>
              {(activeLeaf === 'rules' || activeLeaf === 'overview' || activeLeaf === 'settings' || activeLeaf === 'purge') && (
                <>
                  <label className="block text-xs text-text-muted-v4">
                    Hostname
                    <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Minify flag
                    <select className={inputClass} value={minify} onChange={(event) => setMinify(event.target.value)}>
                      <option value="off">off</option>
                      <option value="on">on</option>
                    </select>
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Compression flag
                    <select className={inputClass} value={compression} onChange={(event) => setCompression(event.target.value)}>
                      <option value="off">off</option>
                      <option value="on">on</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields()}>
                      Save setting
                    </ConsoleBtn>
                  </div>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'purge' ? (
        <ConsoleEmpty
          title="Optimizer and cache purge are not available here"
          hint="This speed desk stores flags only. Origin cache purge stays on the CDN desk at /portal/cloud/cdn when a cache policy exists."
        />
      ) : null}
    </div>
  );
}

export default SpeedConsole;
