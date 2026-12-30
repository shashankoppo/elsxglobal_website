'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  catalogAction,
  createCatalog,
  deleteCatalog,
  listCatalog,
  loadAiStorageCapabilities,
  matchesQuery,
  metaText,
  saveCatalogFields,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'images';
const PATH = '/portal/desk/images';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

export function ImagesConsole({ leaf }: { leaf?: string }) {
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
  const [variants, setVariants] = useState('thumb,hero');
  const [environment, setEnvironment] = useState('production');
  const [formatNote, setFormatNote] = useState('');
  const [binding, setBinding] = useState('');
  const [triggerNote, setTriggerNote] = useState('');
  const [transformReady, setTransformReady] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [catalog, caps] = await Promise.all([listCatalog(KIND), loadAiStorageCapabilities()]);
    setRows(catalog.rows);
    setError(catalog.error || caps.error);
    setTransformReady(Boolean(caps.capabilities?.images.transform));
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'variants')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const variantList = selected ? metaText(selected.metadata, 'variants').split(',').map((item) => item.trim()).filter(Boolean) : [];

  useEffect(() => {
    if (!selected) return;
    setVariants(metaText(selected.metadata, 'variants', 'thumb,hero'));
    setEnvironment(selected.environment || 'production');
    setFormatNote(metaText(selected.metadata, 'formatNote'));
    setBinding(metaText(selected.metadata, 'binding'));
    setTriggerNote(metaText(selected.metadata, 'triggerNote'));
  }, [selected]);

  useEffect(() => {
    if ((activeLeaf !== 'metrics' && activeLeaf !== 'logs') || !selected) return;
    void catalogAction(KIND, selected.id, activeLeaf === 'metrics' ? 'metrics' : 'logs').then((result) => {
      if (result.error) setError(result.error);
      setEvents(result.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { variants, environment, formatNote },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('Image bucket recorded.');
      await load();
    }
  }

  async function saveFields(fields: Record<string, string>, message: string) {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, fields);
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice(message);
    await load();
  }

  async function recordTrigger() {
    if (!selected) return;
    setBusy(true);
    await catalogAction(KIND, selected.id, 'trigger', { triggerNote });
    await saveCatalogFields(KIND, selected.id, { triggerNote });
    setBusy(false);
    setNotice('Trigger note recorded.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete image bucket ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Images is not on this portal." />;

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="Image bucket records for this account. Transforms run only when a transform library is installed." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={transformReady} provider="Image transform runtime" detail={transformReady ? 'Variant transforms run on this deployment.' : 'No sharp or similar library is installed. Transform controls are omitted. Variant lists stay stored fields.'} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Buckets" value={loading ? null : rows.length} />
        <HonestMeter label="Variants" value={selected ? variantList.length : null} />
        <HonestMeter label="Transform" value={transformReady ? 'available' : 'Unavailable'} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record image bucket</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Variants<input className={inputClass} value={variants} onChange={(e) => setVariants(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Format note<input className={inputClass} value={formatNote} onChange={(e) => setFormatNote(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record bucket</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search image buckets" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No image buckets" hint="Record variants as stored fields. Transforms are not invented." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Variants</th><th className="p-2">Format</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'variants', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'formatNote', '—')}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'deployments' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Variants<input className={inputClass} value={variants} onChange={(e) => setVariants(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields({ variants }, 'Variants saved.')}>Save variants</ConsoleBtn>
                  {variantList.length === 0 ? <ConsoleEmpty title="No variants stored" hint="Save a comma-separated variant list." /> : (
                    <ul className="text-xs text-text-secondary-v4">{variantList.map((item) => <li key={item}>{item}</li>)}</ul>
                  )}
                </div>
              ) : null}
              {activeLeaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Format note<input className={inputClass} value={formatNote} onChange={(e) => setFormatNote(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields({ environment, formatNote }, 'Image settings saved.')}>Save settings</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'bindings' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Binding<input className={inputClass} value={binding} onChange={(e) => setBinding(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields({ binding }, 'Binding saved.')}>Save binding</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'triggers' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Trigger<input className={inputClass} value={triggerNote} onChange={(e) => setTriggerNote(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void recordTrigger()}>Record trigger</ConsoleBtn>
                </div>
              ) : null}
              <ConsoleEmpty title="Transform unavailable" hint="This deployment has no image transform library. Stored variant names are labels only." />
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete bucket</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'metrics' || activeLeaf === 'logs' ? (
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

export default ImagesConsole;
