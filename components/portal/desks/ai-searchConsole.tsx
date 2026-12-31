'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  asList,
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  listCatalog,
  loadAiGatewayProbe,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendJson,
  text,
  type AiGatewayProbe,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'ai-search';
const PATH = '/portal/desk/ai-search';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[6rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

type StoredDoc = { id: string; title: string; body: string };

function parseDocs(raw: string): StoredDoc[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => {
        const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return { id: text(row.id, String(index + 1)), title: text(row.title, text(row.id, `doc-${index + 1}`)), body: text(row.body) };
      })
      .filter((doc) => doc.body);
  } catch {
    return [];
  }
}

export function AiSearchConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [probe, setProbe] = useState<AiGatewayProbe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [source, setSource] = useState('docs');
  const [environment, setEnvironment] = useState('production');
  const [documentsJson, setDocumentsJson] = useState('[]');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Record<string, unknown>[]>([]);
  const [hitNote, setHitNote] = useState('');
  const [probeError, setProbeError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [catalog, gateway] = await Promise.all([listCatalog(KIND), loadAiGatewayProbe()]);
    setRows(catalog.rows);
    setError(catalog.error);
    setProbe(gateway.probe);
    setProbeError(gateway.error);
    setSelectedId((prev) => (prev && catalog.rows.some((row) => row.id === prev) ? prev : catalog.rows[0]?.id || null));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'source')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const docs = selected ? parseDocs(metaText(selected.metadata, 'documentsJson', '[]')) : [];

  useEffect(() => {
    if (!selected) return;
    setSource(metaText(selected.metadata, 'source', 'docs'));
    setEnvironment(selected.environment || 'production');
    setDocumentsJson(metaText(selected.metadata, 'documentsJson', '[]'));
    setQuery(metaText(selected.metadata, 'lastQuery'));
  }, [selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { source, environment, documents: '0', documentsJson: '[]' },
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else {
      setName('');
      setNotice('Retrieval index recorded.');
      await load();
    }
  }

  async function saveIndex() {
    if (!selected) return;
    const stored = parseDocs(documentsJson);
    setBusy(true);
    const result = await saveCatalogFields(KIND, selected.id, {
      source,
      environment,
      documentsJson,
      documents: String(stored.length),
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Index fields saved.');
    await load();
  }

  async function runQuery() {
    if (!selected || !query.trim()) return;
    setBusy(true);
    setHits([]);
    setHitNote('');
    setError(null);
    const recorded = await catalogAction(KIND, selected.id, 'query', { query: query.trim() });
    const stored = parseDocs(metaText(selected.metadata, 'documentsJson', documentsJson));
    if (!stored.length) {
      setBusy(false);
      setHitNote('Hits stay empty until documents are stored on this index. The query text was recorded.');
      await load();
      if (recorded.error) setError(recorded.error);
      return;
    }
    const probeDown = Boolean(probeError) || !probe?.operational;
    const result = await sendJson('/api/cloud/ai-gateway', 'POST', {
      action: 'retrieve',
      query: query.trim(),
      documents: stored,
    });
    setBusy(false);
    if (!result.ok) {
      const gatewayError = result.error || 'Retrieval did not return hits.';
      setHitNote(
        probeDown
          ? `${probeError || probe?.detail || 'Gateway probe has not succeeded.'} ${gatewayError} Neighbors were not invented.`
          : `${gatewayError} Neighbors were not invented.`,
      );
      await load();
      setError(recorded.error || gatewayError);
      return;
    }
    const data = dataOf(result.json);
    const returned = asList(data.hits);
    const owned = returned.filter((hit) => {
      const id = text(hit.id);
      return stored.some((doc) => id === doc.id || id.endsWith(`:${doc.id}`));
    });
    setHits(owned);
    const notes = [
      probeDown ? probeError || probe?.detail || 'Gateway probe has not succeeded. Vector retrieval stayed closed.' : '',
      text(data.note, text(data.mode, owned.length ? 'Retrieval returned stored-document hits.' : 'Retrieval returned no stored-document hits.')),
      returned.length && !owned.length ? 'Returned hits were not documents on this index, so they were not shown.' : '',
    ].filter(Boolean);
    setHitNote(notes.join(' '));
    await load();
    if (recorded.error) setError(recorded.error);
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete index ${row.name}?`)) return;
    const result = await deleteCatalog(row.id);
    if (result.error) setError(result.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="AI Search is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on AI Search. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description={contract.summary} breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={Boolean(probe?.operational)} provider="AI gateway" detail={probeError ? `${probeError} Hits still come only from documents stored on this index.` : probe?.operational ? 'Embeddings may run when the gateway answers. Hits still come only from documents stored on this index.' : `${probe?.detail || 'Gateway probe has not succeeded.'} Vector retrieval stays closed; lexical hits, if any, still come only from documents stored on this index. Query text is still recorded.`} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Indexes" value={loading ? null : rows.length} />
        <HonestMeter label="Documents on selected" value={selected ? docs.length : null} />
        <HonestMeter label="Probe" value={probe?.status || null} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="AI Search" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing AI Search…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'indexes' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record retrieval index</p>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Source<input className={inputClass} value={source} onChange={(e) => setSource(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record index</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search indexes" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No retrieval indexes" hint="Record an index, then store documents as JSON with id, title, and body." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,24rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Source</th><th className="p-2">Documents</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'source', '—')}</td>
                    <td className="p-2">{metaText(row.metadata, 'documents', String(parseDocs(metaText(row.metadata, 'documentsJson', '[]')).length))}</td>
                    <td className="p-2">{row.status}</td>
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
                  <label className="grid gap-1 text-xs text-text-muted-v4">Source<input className={inputClass} value={source} onChange={(e) => setSource(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Documents JSON<textarea className={areaClass} value={documentsJson} onChange={(e) => setDocumentsJson(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveIndex()}>Save index</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'query' ? (
                <div className="space-y-2">
                  <textarea className={areaClass} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Query text" />
                  <ConsoleBtn variant="primary" disabled={busy || !query.trim()} onClick={() => void runQuery()}>Run query</ConsoleBtn>
                  {hitNote ? <p className="text-xs text-text-muted-v4">{hitNote}</p> : null}
                  {hits.length === 0 ? <ConsoleEmpty title="No hits" hint="Hits are not invented. Store documents on this index, then query." /> : hits.map((hit, index) => (
                    <div key={text(hit.id, String(index))} className="rounded border border-hairline p-2 text-xs">
                      <p className="font-medium">{text(hit.title, text(hit.id))}</p>
                      <p className="text-text-muted-v4">{text(hit.excerpt, text(hit.body))}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete index</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default AiSearchConsole;
