'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  aiStorageRuntimeGet,
  aiStorageRuntimePost,
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'hyperdrive';
const PATH = '/portal/desk/hyperdrive';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

export function HyperdriveConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [originHost, setOriginHost] = useState('');
  const [originPort, setOriginPort] = useState('5432');
  const [database, setDatabase] = useState('app');
  const [queryNote, setQueryNote] = useState('');
  const [poolLatency, setPoolLatency] = useState<number | null>(null);
  const [poolConnected, setPoolConnected] = useState(false);
  const [probeReason, setProbeReason] = useState('Store an origin host, then probe it.');

  const load = useCallback(async () => {
    setLoading(true);
    const catalog = await listCatalog(KIND);
    setRows(catalog.rows);
    setError(catalog.error);
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'originHost')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setOriginHost(metaText(selected.metadata, 'originHost'));
    setOriginPort(metaText(selected.metadata, 'originPort', '5432'));
    setDatabase(metaText(selected.metadata, 'database', 'app'));
    setQueryNote(metaText(selected.metadata, 'query'));
  }, [selected]);

  useEffect(() => {
    if (!selected) {
      setPoolLatency(null);
      setPoolConnected(false);
      return;
    }
    void aiStorageRuntimeGet('hyperdrive', selected.id).then((result) => {
      const json = dataOf(result.json) as { poolLatency?: number | null; poolConnected?: boolean; probeReason?: string };
      setPoolLatency(typeof json.poolLatency === 'number' ? json.poolLatency : null);
      setPoolConnected(Boolean(json.poolConnected));
      if (json.probeReason) setProbeReason(json.probeReason);
    });
  }, [selected]);

  useEffect(() => {
    if ((activeLeaf !== 'events' && activeLeaf !== 'metrics') || !selected) return;
    void catalogAction(KIND, selected.id, 'logs').then((result) => {
      if (result.error) setError(result.error);
      setEvents(result.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim() || !originHost.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      metadata: { originHost: originHost.trim(), originPort, database },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('Origin config stored. Probe the origin to measure TCP latency.');
      await load();
    }
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const saved = await aiStorageRuntimePost({
      product: 'hyperdrive',
      action: 'save-origin',
      id: selected.id,
      originHost,
      originPort,
      database,
    });
    setBusy(false);
    if (!saved.ok) setError(saved.error);
    else {
      const json = dataOf(saved.json) as { poolLatency?: number | null; poolConnected?: boolean; probeReason?: string };
      setPoolLatency(typeof json.poolLatency === 'number' ? json.poolLatency : null);
      setPoolConnected(Boolean(json.poolConnected));
      if (json.probeReason) setProbeReason(json.probeReason);
      setNotice(json.probeReason || 'Origin settings saved and probed.');
    }
    await load();
  }

  async function saveQueryNote() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { query: queryNote });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Query note saved. SQL is not executed from this leaf.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete accelerator ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Hyperdrive is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Hyperdrive. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="Origin host, port, and database name stored for this account. A TCP probe measures origin reachability." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={poolConnected} provider="Origin TCP probe" detail={probeReason} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Configs" value={loading ? null : rows.length} />
        <HonestMeter label="Origin" value={selected ? `${metaText(selected.metadata, 'originHost', '—')}:${metaText(selected.metadata, 'originPort', '—')}` : null} />
        <HonestMeter label="Database" value={selected ? metaText(selected.metadata, 'database') || null : null} />
        <HonestMeter label="Origin latency" value={poolLatency == null ? 'Unavailable' : `${poolLatency} ms`} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Hyperdrive" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing Hyperdrive…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'origins' || activeLeaf === 'query' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Store accelerator origin</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Origin host<input className={inputClass} value={originHost} onChange={(e) => setOriginHost(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Origin port<input className={inputClass} value={originPort} onChange={(e) => setOriginPort(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Database<input className={inputClass} value={database} onChange={(e) => setDatabase(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim() || !originHost.trim()} onClick={() => void create()}>Store origin</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search accelerators" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No accelerator configs" hint="Store an origin host, port, and database name." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Origin</th><th className="p-2">Database</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'originHost', '—')}:{metaText(row.metadata, 'originPort', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'database', '—')}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'settings' || activeLeaf === 'overview' || activeLeaf === 'origins' || activeLeaf === 'query') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Origin host<input className={inputClass} value={originHost} onChange={(e) => setOriginHost(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Origin port<input className={inputClass} value={originPort} onChange={(e) => setOriginPort(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Database<input className={inputClass} value={database} onChange={(e) => setDatabase(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>Save and probe origin</ConsoleBtn>
                  <p className="text-xs text-text-muted-v4">{probeReason}</p>
                </div>
              ) : null}
              {activeLeaf === 'query' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Query note<textarea className="min-h-[8rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={queryNote} onChange={(e) => setQueryNote(e.target.value)} /></label>
                  <ConsoleBtn disabled={busy} onClick={() => void saveQueryNote()}>Save query</ConsoleBtn>
                  <ConsoleEmpty title="SQL execution unavailable" hint="This leaf stores a query note and can probe the origin. It does not run SQL against the origin." />
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete config</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'events' || activeLeaf === 'metrics' ? (
        <div className="space-y-2">
          {events.length === 0 ? <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change." /> : events.map((event, index) => (
            <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
              {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
              <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default HyperdriveConsole;
