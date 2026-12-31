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
  asList,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  text,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'vectorize';
const PATH = '/portal/desk/vectorize';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[6rem] w-full rounded border border-hairline bg-background px-2 py-1 font-mono text-sm';

type MatchRow = { id: string; score: number };

export function VectorizeConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [dimensions, setDimensions] = useState('8');
  const [metric, setMetric] = useState('cosine');
  const [vectorsJson, setVectorsJson] = useState('[{"id":"a","values":[1,0,0,0,0,0,0,0]}]');
  const [query, setQuery] = useState('[1,0,0,0,0,0,0,0]');
  const [vectorCount, setVectorCount] = useState<number | null>(null);
  const [matches, setMatches] = useState<MatchRow[] | null>(null);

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
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'metric')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setDimensions(metaText(selected.metadata, 'dimensions', '8'));
    setMetric(metaText(selected.metadata, 'metric', 'cosine'));
    setMatches(null);
    void aiStorageRuntimeGet('vectorize', selected.id).then((runtime) => {
      if (!runtime.ok) {
        setVectorCount(null);
        return;
      }
      const count = dataOf(runtime.json).vectorCount;
      setVectorCount(typeof count === 'number' ? count : 0);
    });
  }, [selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      metadata: { dimensions, metric, vectorCount: 0 },
    });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('Vector index created. Store embeddings before searching.');
      await load();
    }
  }

  async function saveIndex() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { dimensions, metric });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Index shape saved.');
    await load();
  }

  async function upsertVectors() {
    if (!selected || !vectorsJson.trim()) return;
    setBusy(true);
    const saved = await aiStorageRuntimePost(
      { product: 'vectorize', action: 'upsert', id: selected.id, vectorsJson: vectorsJson.trim(), dimensions: Number(dimensions) },
      'Vectors were not stored.',
    );
    setBusy(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    const count = dataOf(saved.json).vectorCount;
    setVectorCount(typeof count === 'number' ? count : null);
    setNotice('Embeddings stored on this index.');
    setError(null);
    await load();
  }

  async function runQuery() {
    if (!selected || !query.trim()) return;
    setBusy(true);
    const ran = await aiStorageRuntimePost(
      { product: 'vectorize', action: 'query', id: selected.id, query: query.trim(), topK: 5 },
      'Neighbor search did not run.',
    );
    setBusy(false);
    if (!ran.ok) {
      setError(ran.error);
      setMatches(null);
      return;
    }
    const next = asList(dataOf(ran.json).matches).map((row) => ({
      id: text(row.id),
      score: typeof row.score === 'number' ? row.score : Number(row.score) || 0,
    }));
    setMatches(next);
    setNotice(`${next.length} neighbor(s) from brute-force search over stored embeddings.`);
    setError(null);
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete index ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Vectorize is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Vectorize. Use the desk tabs to open a listed leaf." />;
  }

  const stored = vectorCount ?? 0;
  const searchReady = stored > 0;

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="Brute-force neighbor search over embeddings stored on this account." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={searchReady} provider="In-process vector search" detail={searchReady ? 'Queries score stored embeddings with the index metric on this deployment.' : 'Store embeddings on this index before neighbor search can run.'} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Indexes" value={loading ? null : rows.length} />
        <HonestMeter label="Dimensions" value={selected ? metaText(selected.metadata, 'dimensions') || null : null} />
        <HonestMeter label="Vectors" value={selected ? stored : null} />
        <HonestMeter label="Neighbor search" value={searchReady ? 'brute-force' : 'Unavailable'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Vectorize" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing Vectorize…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'indexes' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Create vector index</p>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Dimensions<input className={inputClass} value={dimensions} onChange={(e) => setDimensions(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Metric
              <select className={inputClass} value={metric} onChange={(e) => setMetric(e.target.value)}>
                <option>cosine</option><option>euclidean</option><option>dot</option>
              </select>
            </label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Create index</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search indexes" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No vector indexes" hint="Create an index, then store embeddings as JSON." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Dimensions</th><th className="p-2">Metric</th><th className="p-2">Vectors</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'dimensions', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'metric', '—')}</td>
                    <td className="p-2">{row.id === selected?.id ? String(stored) : metaText(row.metadata, 'vectorCount', '0')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'indexes' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Dimensions<input className={inputClass} value={dimensions} onChange={(e) => setDimensions(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">
                    Metric
                    <select className={inputClass} value={metric} onChange={(e) => setMetric(e.target.value)}>
                      <option>cosine</option><option>euclidean</option><option>dot</option>
                    </select>
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveIndex()}>Save index</ConsoleBtn>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Embeddings JSON<textarea className={areaClass} value={vectorsJson} onChange={(e) => setVectorsJson(e.target.value)} /></label>
                  <ConsoleBtn disabled={busy || !vectorsJson.trim()} onClick={() => void upsertVectors()}>Store embeddings</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'query' ? (
                <div className="space-y-2">
                  {searchReady ? (
                    <>
                      <label className="grid gap-1 text-xs text-text-muted-v4">Query vector<textarea className={areaClass} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
                      <ConsoleBtn variant="primary" disabled={busy || !query.trim()} onClick={() => void runQuery()}>Search neighbors</ConsoleBtn>
                      {matches && matches.length === 0 ? <ConsoleEmpty title="No neighbors" hint="Search ran and returned an empty list." /> : null}
                      {matches && matches.length > 0 ? (
                        <ul className="text-xs text-text-secondary-v4">{matches.map((row) => <li key={row.id}>{row.id} · {row.score.toFixed(4)}</li>)}</ul>
                      ) : null}
                    </>
                  ) : (
                    <ConsoleEmpty title="Neighbor search unavailable" hint="No embeddings are stored on this index. Query-as-search stays closed until vectors are saved." />
                  )}
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete index</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default VectorizeConsole;
