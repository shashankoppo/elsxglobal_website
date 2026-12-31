'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  createPipeline,
  deletePipeline,
  loadPipelineDesk,
  runPipeline,
  savePipeline,
} from '@/lib/pipelines/client';
import type { PipelineEvent, PipelineRecord, PipelineStore, PipelineStoreKind } from '@/lib/pipelines/types';
import { matchesQuery, formatWhen } from '@/lib/portal/desks/ai-storage-http';

const PATH = '/portal/desk/pipelines';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';

function storeOptions(kind: PipelineStoreKind, kv: PipelineStore[], buckets: PipelineStore[]): PipelineStore[] {
  return kind === 'kv' ? kv : buckets;
}

function storeLabel(kind: PipelineStoreKind, name: string): string {
  return `${kind === 'kv' ? 'KV' : 'bucket'} ${name || '—'}`;
}

export function PipelinesConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById('pipelines');
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<PipelineRecord[]>([]);
  const [kvStores, setKvStores] = useState<PipelineStore[]>([]);
  const [buckets, setBuckets] = useState<PipelineStore[]>([]);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [providerName, setProviderName] = useState('Account KV and object stores');
  const [providerDetail, setProviderDetail] = useState('Pipeline records stay on this account.');
  const [meters, setMeters] = useState({
    pipelines: null as number | null,
    kvNamespaces: null as number | null,
    buckets: null as number | null,
    lastCopied: null as number | null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState<PipelineStoreKind>('kv');
  const [source, setSource] = useState('');
  const [sinkType, setSinkType] = useState<PipelineStoreKind>('kv');
  const [sink, setSink] = useState('');

  const load = useCallback(async (id?: string | null) => {
    setLoading(true);
    const result = await loadPipelineDesk(id || undefined);
    if (result.error || !result.desk) {
      setError(result.error);
      setRows([]);
      setLoading(false);
      return;
    }
    const desk = result.desk;
    setRows(desk.pipelines);
    setKvStores(desk.stores.kv);
    setBuckets(desk.stores.buckets);
    setConnected(desk.provider.connected);
    setProviderName(desk.provider.name);
    setProviderDetail(desk.provider.detail);
    setMeters(desk.meters);
    setEvents(desk.events || []);
    setError(null);
    setSelectedId((prev) => {
      const wanted = id || prev;
      if (wanted && desk.pipelines.some((row) => row.id === wanted)) return wanted;
      return desk.pipelines[0]?.id || null;
    });
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load(selectedId) });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${row.source} ${row.sink} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const selectedIdForForm = selected?.id || null;
  const selectedSourceType = selected?.sourceType;
  const selectedSource = selected?.source;
  const selectedSinkType = selected?.sinkType;
  const selectedSink = selected?.sink;

  useEffect(() => {
    if (!selectedIdForForm || !selectedSourceType || !selectedSinkType) return;
    setSourceType(selectedSourceType);
    setSource(selectedSource || '');
    setSinkType(selectedSinkType);
    setSink(selectedSink || '');
  }, [selectedIdForForm, selectedSourceType, selectedSource, selectedSinkType, selectedSink]);

  useEffect(() => {
    if ((activeLeaf !== 'runs' && activeLeaf !== 'metrics') || !selectedIdForForm) return;
    void load(selectedIdForForm);
  }, [activeLeaf, selectedIdForForm, load]);

  useEffect(() => {
    const options = storeOptions(sourceType, kvStores, buckets);
    if (!options.length) return;
    if (source && options.some((row) => row.name === source || row.id === source)) return;
    setSource(options[0]?.name || '');
  }, [sourceType, kvStores, buckets, source]);

  useEffect(() => {
    const options = storeOptions(sinkType, kvStores, buckets);
    if (!options.length) return;
    if (sink && options.some((row) => row.name === sink || row.id === sink)) return;
    const fallback = options.find((row) => row.name !== source) || options[0];
    setSink(fallback?.name || '');
  }, [sinkType, kvStores, buckets, sink, source]);

  async function create() {
    if (!name.trim() || !source || !sink) return;
    setBusy(true);
    const result = await createPipeline({
      name: name.trim(),
      sourceType,
      source,
      sinkType,
      sink,
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else {
      setName('');
      setNotice('Pipeline saved. Run copies data only when both stores exist on this account.');
      await load();
    }
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const result = await savePipeline({
      id: selected.id,
      sourceType,
      source,
      sinkType,
      sink,
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Source and sink saved.');
    await load(selected.id);
  }

  async function runSelected() {
    if (!selected) return;
    setBusy(true);
    const result = await runPipeline(selected.id);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      setNotice(null);
    } else {
      setError(null);
      setNotice(result.detail || `Copied ${result.copied ?? 0} item(s).`);
    }
    await load(selected.id);
  }

  async function remove(row: PipelineRecord) {
    if (!window.confirm(`Delete pipeline ${row.name}?`)) return;
    const result = await deletePipeline(row.id);
    if (result.error) setError(result.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Pipelines is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Pipelines. Use the desk tabs to open a listed leaf." />;
  }

  const sourceChoices = storeOptions(sourceType, kvStores, buckets);
  const sinkChoices = storeOptions(sinkType, kvStores, buckets);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={contract.label}
        description="Copy keys or objects between stores that already exist on this account."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: `/portal/hub/${contract.group}`, label: contract.group },
          { label: contract.label },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load(selectedId)} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner connected={connected} provider={providerName} detail={providerDetail} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Pipelines" value={loading ? null : meters.pipelines} />
        <HonestMeter label="KV namespaces" value={loading ? null : meters.kvNamespaces} />
        <HonestMeter label="Buckets" value={loading ? null : meters.buckets} />
        <HonestMeter label="Last copied" value={selected ? selected.lastCopied : meters.lastCopied} />
      </div>
      <p className="text-xs text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'}. Create stores on{' '}
        <Link className="underline" href="/portal/cloud/kv">
          KV
        </Link>{' '}
        and{' '}
        <Link className="underline" href="/portal/cloud/storage">
          object storage
        </Link>{' '}
        before a run can copy data.
      </p>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load(selectedId)} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Pipelines" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing pipelines…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'pipelines' || activeLeaf === 'objects' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Create pipeline</p>
          <p className="text-xs text-text-muted-v4">
            Source and sink must already exist. A run copies current keys or objects. If the sink cannot be reached, the run fails.
          </p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Name
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Source type
              <select className={inputClass} value={sourceType} onChange={(e) => setSourceType(e.target.value as PipelineStoreKind)}>
                <option value="kv">KV namespace</option>
                <option value="storage">Storage bucket</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Source
              {sourceChoices.length ? (
                <select className={inputClass} value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="">Choose source</option>
                  {source && !sourceChoices.some((row) => row.name === source) ? (
                    <option value={source}>{source} (not on this account)</option>
                  ) : null}
                  {sourceChoices.map((row) => (
                    <option key={row.id} value={row.name}>
                      {row.name}
                      {row.itemCount == null ? '' : ` (${row.itemCount})`}
                    </option>
                  ))}
                </select>
              ) : (
                <input className={inputClass} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Existing store name" />
              )}
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Sink type
              <select className={inputClass} value={sinkType} onChange={(e) => setSinkType(e.target.value as PipelineStoreKind)}>
                <option value="kv">KV namespace</option>
                <option value="storage">Storage bucket</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Sink
              {sinkChoices.length ? (
                <select className={inputClass} value={sink} onChange={(e) => setSink(e.target.value)}>
                  <option value="">Choose sink</option>
                  {sink && !sinkChoices.some((row) => row.name === sink) ? (
                    <option value={sink}>{sink} (not on this account)</option>
                  ) : null}
                  {sinkChoices.map((row) => (
                    <option key={row.id} value={row.name}>
                      {row.name}
                      {row.itemCount == null ? '' : ` (${row.itemCount})`}
                    </option>
                  ))}
                </select>
              ) : (
                <input className={inputClass} value={sink} onChange={(e) => setSink(e.target.value)} placeholder="Existing store name" />
              )}
            </label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim() || !source || !sink} onClick={() => void create()}>
            Save pipeline
          </ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search pipelines" />
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No pipelines" hint="Save a source and sink. Empty stays empty until a write succeeds." />
      ) : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Source</th>
                  <th className="p-2">Sink</th>
                  <th className="p-2">Last copied</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{storeLabel(row.sourceType, row.source)}</td>
                    <td className="p-2">{storeLabel(row.sinkType, row.sink)}</td>
                    <td className="p-2">{row.lastCopied == null ? 'Unavailable' : row.lastCopied}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">
                {storeLabel(selected.sourceType, selected.source)} → {storeLabel(selected.sinkType, selected.sink)}
              </p>
              <p className="text-xs text-text-muted-v4">Last run: {formatWhen(selected.lastRunAt)}</p>
              {selected.lastError ? <p className="text-xs text-bad">{selected.lastError}</p> : null}
              {(activeLeaf === 'sources' || activeLeaf === 'sinks' || activeLeaf === 'pipelines' || activeLeaf === 'objects' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Source type
                    <select className={inputClass} value={sourceType} onChange={(e) => setSourceType(e.target.value as PipelineStoreKind)}>
                      <option value="kv">KV namespace</option>
                      <option value="storage">Storage bucket</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Source
                    {sourceChoices.length ? (
                      <select className={inputClass} value={source} onChange={(e) => setSource(e.target.value)}>
                        {source && !sourceChoices.some((row) => row.name === source) ? (
                          <option value={source}>{source} (not on this account)</option>
                        ) : null}
                        {sourceChoices.map((row) => (
                          <option key={row.id} value={row.name}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input className={inputClass} value={source} onChange={(e) => setSource(e.target.value)} />
                    )}
                  </label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Sink type
                    <select className={inputClass} value={sinkType} onChange={(e) => setSinkType(e.target.value as PipelineStoreKind)}>
                      <option value="kv">KV namespace</option>
                      <option value="storage">Storage bucket</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Sink
                    {sinkChoices.length ? (
                      <select className={inputClass} value={sink} onChange={(e) => setSink(e.target.value)}>
                        {sink && !sinkChoices.some((row) => row.name === sink) ? (
                          <option value={sink}>{sink} (not on this account)</option>
                        ) : null}
                        {sinkChoices.map((row) => (
                          <option key={row.id} value={row.name}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input className={inputClass} value={sink} onChange={(e) => setSink(e.target.value)} />
                    )}
                  </label>
                  <ConsoleBtn disabled={busy} onClick={() => void saveSettings()}>
                    Save source and sink
                  </ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'overview' || activeLeaf === 'runs' || activeLeaf === 'pipelines' || activeLeaf === 'objects' ? (
                <ConsoleBtn variant="primary" disabled={busy} onClick={() => void runSelected()}>
                  Run copy
                </ConsoleBtn>
              ) : null}
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>
                Delete pipeline
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'runs' || activeLeaf === 'metrics' ? (
        <div className="space-y-2">
          {events.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change or a run finishes." />
          ) : (
            events.map((event, index) => (
              <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
                {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
                <span className="block text-xs text-text-muted-v4">{event.detail}</span>
                <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export default PipelinesConsole;
