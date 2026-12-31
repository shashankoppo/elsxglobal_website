'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { deskContractById } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  aiStorageRuntimeGet,
  aiStorageRuntimePost,
  asList,
  catalogAction,
  createCatalog,
  dataOf,
  deleteCatalog,
  formatWhen,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  text,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'd1';
const PATH = '/portal/desk/d1';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[8rem] w-full rounded border border-hairline bg-background px-2 py-1 font-mono text-sm';

type QueryResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  mutated: boolean;
  tables: { name: string; rows: number }[];
};

export function D1Console({ leaf }: { leaf?: string }) {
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
  const [environment, setEnvironment] = useState('production');
  const [sql, setSql] = useState('SELECT 1 AS ok');
  const [tables, setTables] = useState<{ name: string; rows: number }[]>([]);
  const [result, setResult] = useState<QueryResult | null>(null);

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
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'engine')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setEnvironment(selected.environment || 'production');
    setSql(metaText(selected.metadata, 'lastQuery', 'SELECT 1 AS ok'));
    setResult(null);
    void aiStorageRuntimePost({ product: 'd1', action: 'init', id: selected.id }).then(() =>
      aiStorageRuntimeGet('d1', selected.id).then((runtime) => {
        if (!runtime.ok) return;
        const listed = asList(dataOf(runtime.json).tables).map((row) => ({
          name: text(row.name),
          rows: typeof row.rows === 'number' ? row.rows : Number(row.rows) || 0,
        }));
        setTables(listed);
      }),
    );
  }, [selected]);

  useEffect(() => {
    if (activeLeaf !== 'metrics' || !selected) return;
    void catalogAction(KIND, selected.id, 'logs').then((next) => {
      if (next.error) setError(next.error);
      setEvents(next.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const created = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { engine: 'sqlite', environment },
    });
    if (created.row) await aiStorageRuntimePost({ product: 'd1', action: 'init', id: created.row.id });
    setBusy(false);
    if (created.error) setError(created.error);
    else {
      setName('');
      setNotice('In-process SQLite database created for this account.');
      await load();
    }
  }

  async function saveSettings() {
    if (!selected) return;
    setBusy(true);
    const saved = await saveCatalogFields(KIND, selected.id, { engine: 'sqlite', environment });
    setBusy(false);
    if (saved.error) setError(saved.error);
    else setNotice('Database settings saved.');
    await load();
  }

  async function runSql() {
    if (!selected || !sql.trim()) return;
    setBusy(true);
    const ran = await aiStorageRuntimePost(
      { product: 'd1', action: 'query', id: selected.id, sql: sql.trim() },
      'SQL did not run on this database.',
    );
    setBusy(false);
    if (!ran.ok) {
      setError(ran.error);
      setResult(null);
      return;
    }
    const data = dataOf(ran.json);
    const next: QueryResult = {
      columns: Array.isArray(data.columns) ? data.columns.map((item) => String(item)) : [],
      rows: asList(data.rows),
      mutated: Boolean(data.mutated),
      tables: asList(data.tables).map((row) => ({ name: text(row.name), rows: Number(row.rows) || 0 })),
    };
    setResult(next);
    setTables(next.tables);
    setNotice(next.mutated ? 'Statement ran on this account’s in-process SQLite database.' : `${next.rows.length} row(s) returned.`);
    setError(null);
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete database ${row.name}?`)) return;
    const deleted = await deleteCatalog(row.id);
    if (deleted.error) setError(deleted.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Serverless SQL is not on this portal." />;

  const tableCount = tables.length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description="In-process SQLite for this account. Each database stays isolated to the signed-in tenant." breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected provider="In-process SQLite" detail="CREATE, INSERT, UPDATE, DELETE, and SELECT run against this account’s stored database. Other tenants are never opened." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Databases" value={loading ? null : rows.length} />
        <HonestMeter label="Engine" value={selected ? 'sqlite' : null} />
        <HonestMeter label="Tables" value={selected ? tableCount : null} />
        <HonestMeter label="Query runner" value={selected ? 'in-process' : null} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'tables' ? (
        <div className="space-y-2 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Tables{selected ? ` · ${selected.name}` : ''}</p>
          {!selected ? <ConsoleEmpty title="No database selected" hint="Create a database, then list tables from this account’s in-process SQLite file." /> : tables.length === 0 ? (
            <ConsoleEmpty title="No tables yet" hint="Open Console and run CREATE TABLE. Empty stays empty until a statement succeeds." />
          ) : (
            <ul className="text-sm text-text-secondary-v4">{tables.map((table) => <li key={table.name}>{table.name} · {table.rows} row(s)</li>)}</ul>
          )}
        </div>
      ) : null}

      {activeLeaf === 'overview' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Create SQL database</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Create database</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search databases" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No SQL databases" hint="Create a database to run SQLite on this deployment." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,24rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Engine</th><th className="p-2">Last query</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'engine', 'sqlite')}</td>
                    <td className="p-2">{formatWhen(row.metadata.lastQueryAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <p className="text-xs text-text-muted-v4">Engine: sqlite (in-process, this account only)</p>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSettings()}>Save settings</ConsoleBtn>
                  {tables.length === 0 ? <p className="text-xs text-text-muted-v4">No tables yet. Run CREATE TABLE on the Query leaf.</p> : (
                    <ul className="text-xs text-text-secondary-v4">{tables.map((table) => <li key={table.name}>{table.name} · {table.rows} row(s)</li>)}</ul>
                  )}
                </div>
              ) : null}
              {activeLeaf === 'query' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">SQL<textarea className={areaClass} value={sql} onChange={(e) => setSql(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy || !sql.trim()} onClick={() => void runSql()}>Run SQL</ConsoleBtn>
                  <p className="text-xs text-text-muted-v4">One statement per run. ATTACH and filesystem commands are rejected.</p>
                  {result && !result.mutated ? (
                    result.rows.length === 0 ? <ConsoleEmpty title="No rows" hint="The SELECT completed and returned an empty set." /> : (
                      <div className="overflow-x-auto rounded border border-hairline">
                        <table className="w-full text-left text-xs">
                          <thead><tr>{result.columns.map((col) => <th key={col} className="p-2">{col}</th>)}</tr></thead>
                          <tbody>
                            {result.rows.map((row, index) => (
                              <tr key={String(index)} className="border-t border-hairline">
                                {result.columns.map((col) => <td key={col} className="p-2">{row[col] == null ? '—' : String(row[col])}</td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : null}
                  {result?.mutated ? <p className="text-xs text-text-secondary-v4">Write stored. Tables: {result.tables.map((table) => table.name).join(', ') || 'none'}</p> : null}
                </div>
              ) : null}
              <p className="text-[11px] text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'}</p>
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete database</ConsoleBtn>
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

export default D1Console;
