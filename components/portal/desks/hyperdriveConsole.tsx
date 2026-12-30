'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  aiStorageRuntimePost,
  catalogAction,
  createCatalog,
  deleteCatalog,
  listCatalog,
  matchesQuery,
  metaText,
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
  }, [selected]);

  useEffect(() => {
    if (activeLeaf !== 'metrics' || !selected) return;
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
      setNotice('Origin config stored. Pool latency stays unavailable until this desk actually connects.');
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
    else setNotice('Origin settings saved. Pool latency remains unavailable.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete accelerator ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Hyperdrive is not on this portal." />;

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="Origin host, port, and database name stored for this account. No pooler is attached." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={false} provider="Connection pooler" detail="Origin config is stored here. This desk does not open the origin, so pool latency stays unavailable." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Configs" value={loading ? null : rows.length} />
        <HonestMeter label="Origin" value={selected ? `${metaText(selected.metadata, 'originHost', '—')}:${metaText(selected.metadata, 'originPort', '—')}` : null} />
        <HonestMeter label="Database" value={selected ? metaText(selected.metadata, 'database') || null : null} />
        <HonestMeter label="Pool latency" value="Unavailable" />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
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
              {(activeLeaf === 'settings' || activeLeaf === 'overview' || activeLeaf === 'query') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Origin host<input className={inputClass} value={originHost} onChange={(e) => setOriginHost(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Origin port<input className={inputClass} value={originPort} onChange={(e) => setOriginPort(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Database<input className={inputClass} value={database} onChange={(e) => setDatabase(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>Save origin</ConsoleBtn>
                  <ConsoleEmpty title="Pool latency unavailable" hint="This desk stores the origin. It does not connect, so latency is not measured." />
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete config</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'metrics' ? (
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
