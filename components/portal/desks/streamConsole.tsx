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
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendForm,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'stream';
const PATH = '/portal/desk/stream';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

export function StreamConsole({ leaf }: { leaf?: string }) {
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
  const [sourceUrl, setSourceUrl] = useState('');
  const [duration, setDuration] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [binding, setBinding] = useState('');
  const [triggerNote, setTriggerNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);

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
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'sourceUrl')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setSourceUrl(metaText(selected.metadata, 'sourceUrl'));
    setDuration(metaText(selected.metadata, 'duration'));
    setEnvironment(selected.environment || 'production');
    setBinding(metaText(selected.metadata, 'binding'));
    setTriggerNote(metaText(selected.metadata, 'triggerNote'));
  }, [selected]);

  useEffect(() => {
    if (!selected) {
      setPlaybackUrl(null);
      return;
    }
    void aiStorageRuntimeGet(KIND, selected.id).then((result) => {
      const json = dataOf(result.json);
      setPlaybackUrl(typeof json.playbackUrl === 'string' ? json.playbackUrl : null);
    });
  }, [selected]);

  useEffect(() => {
    if ((activeLeaf !== 'events' && activeLeaf !== 'metrics' && activeLeaf !== 'logs') || !selected) return;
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
      metadata: { sourceUrl, duration, environment },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('Video asset recorded. Upload a media file to enable playback.');
      await load();
    }
  }

  async function upload() {
    if (!selected || !file) return;
    setBusy(true);
    const form = new FormData();
    form.set('product', 'stream');
    form.set('id', selected.id);
    form.set('file', file);
    const uploaded = await sendForm('/api/portal/ai-storage-runtime', form, 'The media file was not stored.');
    setBusy(false);
    if (!uploaded.ok) setError(uploaded.error);
    else {
      setFile(null);
      setNotice('Media stored. Playback uses the uploaded file on this deployment.');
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
    setNotice('Trigger note recorded. This desk does not start a playback job from that note.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete video asset ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Stream is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Stream. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="Upload MP4, WebM, or audio for this account and play it in the browser." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={Boolean(playbackUrl)} provider="Local stream playback" detail="Playback uses the uploaded file on this deployment. Transcoding is unavailable on this desk." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Assets" value={loading ? null : rows.length} />
        <HonestMeter label="Duration" value={selected ? metaText(selected.metadata, 'duration') || null : null} />
        <HonestMeter label="Playback" value={playbackUrl ? 'Ready' : 'Upload required'} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Stream" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing stream assets…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'videos' || activeLeaf === 'deployments' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record video asset</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Source URL<input className={inputClass} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Duration note<input className={inputClass} value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record asset</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search video assets" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No video assets" hint="Record a source URL, then upload a media file." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Source</th><th className="p-2">Duration</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2 truncate">{metaText(row.metadata, 'sourceUrl', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'duration', '—')}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'uploads' || activeLeaf === 'videos' || activeLeaf === 'deployments' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Source URL<input className={inputClass} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields({ sourceUrl }, 'Source saved.')}>Save source</ConsoleBtn>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Media file
                    <input className={inputClass} type="file" accept="video/mp4,video/webm,video/ogg,audio/mpeg,audio/mp4,audio/ogg,audio/wav" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy || !file} onClick={() => void upload()}>Upload media</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Duration note<input className={inputClass} value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields({ duration, environment }, 'Stream settings saved.')}>Save settings</ConsoleBtn>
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
              {activeLeaf === 'playback' || activeLeaf === 'overview' || activeLeaf === 'uploads' || activeLeaf === 'videos' ? (
                playbackUrl ? (
                  <video className="w-full rounded border border-hairline" controls src={playbackUrl} />
                ) : (
                  <ConsoleEmpty title="Playback unavailable" hint="Upload an MP4, WebM, or audio file for this asset." />
                )
              ) : null}
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete asset</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'events' || activeLeaf === 'metrics' || activeLeaf === 'logs' ? (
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

export default StreamConsole;
