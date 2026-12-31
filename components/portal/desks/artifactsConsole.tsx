'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  loadAiStorageCapabilities,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendForm,
  text,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'artifacts';
const PATH = '/portal/desk/artifacts';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

export function ArtifactsConsole({ leaf }: { leaf?: string }) {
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
  const [revisionLabel, setRevisionLabel] = useState('1');
  const [contentType, setContentType] = useState('application/octet-stream');
  const [sizeNote, setSizeNote] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [storageDetail, setStorageDetail] = useState('Checking object storage for this account.');
  const [file, setFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [catalog, caps] = await Promise.all([listCatalog(KIND), loadAiStorageCapabilities()]);
    setRows(catalog.rows);
    setError(catalog.error || caps.error);
    setStorageReady(Boolean(caps.capabilities?.artifacts.storage));
    setStorageDetail(caps.capabilities?.artifacts.detail || 'Artifacts stay catalog-only until object storage answers.');
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'revisionLabel')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setRevisionLabel(metaText(selected.metadata, 'revisionLabel', '1'));
    setContentType(metaText(selected.metadata, 'contentType', 'application/octet-stream'));
    setSizeNote(metaText(selected.metadata, 'sizeNote'));
    setFile(null);
  }, [selected]);

  useEffect(() => {
    if ((activeLeaf !== 'events' && activeLeaf !== 'metrics') || !selected) return;
    void catalogAction(KIND, selected.id, 'logs').then((result) => {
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
      metadata: { revisionLabel, contentType, sizeNote, stored: false },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice(storageReady ? 'Artifact recorded. Upload a file to store bytes.' : 'Artifact recorded as catalog-only.');
      await load();
    }
  }

  async function saveRevision() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { revisionLabel, contentType, sizeNote });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Artifact revision fields saved.');
    await load();
  }

  async function uploadBlob() {
    if (!selected || !file || !storageReady) return;
    setBusy(true);
    const form = new FormData();
    form.set('id', selected.id);
    form.set('revisionLabel', revisionLabel);
    form.set('file', file);
    const uploaded = await sendForm('/api/portal/ai-storage-runtime', form, 'The artifact bytes were not stored.');
    setBusy(false);
    if (!uploaded.ok) {
      setError(uploaded.error);
      return;
    }
    const download = text(dataOf(uploaded.json).download);
    setNotice(download ? 'Artifact bytes stored. Authenticated download stays on object storage.' : 'Artifact bytes stored.');
    setFile(null);
    setError(null);
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete artifact ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Artifacts is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Artifacts. Use the desk tabs to open a listed leaf." />;
  }

  const storedKey = selected ? metaText(selected.metadata, 'objectKey') : '';
  const storedBucket = selected ? metaText(selected.metadata, 'storageBucketId') : '';
  const downloadHref = storedKey && storedBucket
    ? `/api/cloud/storage?bucket=${encodeURIComponent(storedBucket)}&download=${encodeURIComponent(storedKey)}`
    : '';

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description={storageReady ? 'Artifact records with bytes stored on this account’s object store.' : 'Catalog-only artifact records. Object storage did not answer for this account.'} breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={storageReady} provider="Artifact blob store" detail={storageDetail} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Artifacts" value={loading ? null : rows.length} />
        <HonestMeter label="Revision" value={selected ? metaText(selected.metadata, 'revisionLabel') || null : null} />
        <HonestMeter label="Size" value={selected ? metaText(selected.metadata, 'sizeNote') || null : null} />
        <HonestMeter label="Blob store" value={storageReady ? 'object storage' : 'catalog-only'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Artifacts" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing artifacts…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'packages' || activeLeaf === 'objects' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record artifact</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Revision<input className={inputClass} value={revisionLabel} onChange={(e) => setRevisionLabel(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Content type<input className={inputClass} value={contentType} onChange={(e) => setContentType(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Size note<input className={inputClass} value={sizeNote} onChange={(e) => setSizeNote(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record artifact</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search artifacts" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No artifacts" hint="Record a revision. Size stays empty until you store it." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Revision</th><th className="p-2">Type</th><th className="p-2">Size</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'revisionLabel', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'contentType', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'sizeNote', '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'versions' || activeLeaf === 'packages' || activeLeaf === 'objects' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Revision<input className={inputClass} value={revisionLabel} onChange={(e) => setRevisionLabel(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Content type<input className={inputClass} value={contentType} onChange={(e) => setContentType(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Size note<input className={inputClass} value={sizeNote} onChange={(e) => setSizeNote(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveRevision()}>Save revision</ConsoleBtn>
                  {storageReady ? (
                    <>
                      <label className="grid gap-1 text-xs text-text-muted-v4">File<input className={inputClass} type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
                      <ConsoleBtn disabled={busy || !file} onClick={() => void uploadBlob()}>Store bytes</ConsoleBtn>
                      {downloadHref ? <a className="text-xs text-text-secondary-v4 underline" href={downloadHref}>Download stored bytes</a> : <p className="text-xs text-text-muted-v4">No bytes stored yet.</p>}
                    </>
                  ) : (
                    <ConsoleEmpty title="Catalog-only" hint="Object storage did not answer for this account. Publish and blob upload stay omitted." />
                  )}
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete artifact</ConsoleBtn>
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

export default ArtifactsConsole;
