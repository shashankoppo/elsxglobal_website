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
  formatWhen,
  listCatalog,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendJson,
  text,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'agents';
const PATH = '/portal/desk/agents';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[6rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

export function AgentsConsole({ leaf }: { leaf?: string }) {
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
  const [instructions, setInstructions] = useState('');
  const [tools, setTools] = useState('');
  const [sessionNote, setSessionNote] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');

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
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'tools')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setEnvironment(selected.environment || 'production');
    setInstructions(metaText(selected.metadata, 'instructions'));
    setTools(metaText(selected.metadata, 'tools'));
    setSessionNote(metaText(selected.metadata, 'sessionNote'));
  }, [selected]);

  useEffect(() => {
    if (activeLeaf !== 'logs' || !selected) return;
    void catalogAction(KIND, selected.id, 'logs').then((result) => {
      if (result.error) setError(result.error);
      setEvents(result.events);
    });
  }, [activeLeaf, selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { environment, instructions, tools },
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else {
      setName('');
      setNotice('Agent recorded.');
      await load();
    }
  }

  async function saveAgent() {
    if (!selected) return;
    setBusy(true);
    const result = await saveCatalogFields(KIND, selected.id, { environment, instructions, tools, sessionNote });
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Agent fields saved.');
    await load();
  }

  async function recordSession() {
    if (!selected) return;
    setBusy(true);
    setReply('');
    await catalogAction(KIND, selected.id, 'run', { sessionNote: sessionNote || message });
    await saveCatalogFields(KIND, selected.id, { sessionNote: sessionNote || message });
    if (!message.trim()) {
      setBusy(false);
      setNotice('Session note recorded.');
      await load();
      return;
    }
    const composed = [instructions.trim() ? `Instructions: ${instructions.trim()}` : '', tools.trim() ? `Tools: ${tools.trim()}` : '', message.trim()]
      .filter(Boolean)
      .join('\n');
    const result = await sendJson('/api/assistant/chat', 'POST', { message: composed, persona: 'portal' }, 'The assistant session did not return.');
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The assistant session is unavailable. The session note was still recorded.');
      await load();
      return;
    }
    const data = dataOf(result.json);
    setReply(text(data.reply, text(data.message, text(data.content))));
    setNotice('Session recorded.');
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete agent ${row.name}?`)) return;
    const result = await deleteCatalog(row.id);
    if (result.error) setError(result.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Agents is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Agents. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader title={contract.label} description={contract.summary} breadcrumbs={[{ href: '/portal', label: 'Portal' }, { href: `/portal/hub/${contract.group}`, label: contract.group }, { label: contract.label }]} actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>} />
      <ProviderStatusBanner connected={false} provider="Dedicated agent runtime" detail="Agent definitions stay on this account. Session replies come from /api/assistant/chat when that route answers; otherwise the session note is still stored." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Agents" value={loading ? null : rows.length} />
        <HonestMeter label="Tools" value={selected ? metaText(selected.metadata, 'tools') || null : null} />
        <HonestMeter label="Last session" value={selected ? formatWhen(selected.metadata.lastRunAt) : null} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Agents" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing agents…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'tools' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record agent</p>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <label className="grid gap-1 text-xs text-text-muted-v4">Instructions<textarea className={areaClass} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></label>
          <label className="grid gap-1 text-xs text-text-muted-v4">Tools<input className={inputClass} value={tools} onChange={(e) => setTools(e.target.value)} placeholder="search,mail" /></label>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record agent</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search agents" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No agents" hint="Record an agent to store instructions and tools on this account." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,24rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4"><tr><th className="p-2">Name</th><th className="p-2">Tools</th><th className="p-2">Status</th><th className="p-2">Last session</th></tr></thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'tools', '—')}</td>
                    <td className="p-2">{row.status}</td>
                    <td className="p-2">{formatWhen(row.metadata.lastRunAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'tools' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  {activeLeaf === 'settings' ? (
                    <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  ) : null}
                  <label className="grid gap-1 text-xs text-text-muted-v4">Tools<input className={inputClass} value={tools} onChange={(e) => setTools(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Instructions<textarea className={areaClass} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveAgent()}>Save agent</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'sessions' ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Session note<input className={inputClass} value={sessionNote} onChange={(e) => setSessionNote(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Message<textarea className={areaClass} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void recordSession()}>Record session</ConsoleBtn>
                  {reply ? <pre className="overflow-x-auto rounded border border-hairline p-2 text-xs whitespace-pre-wrap">{reply}</pre> : <p className="text-xs text-text-muted-v4">A reply appears only when the assistant route returns one.</p>}
                </div>
              ) : null}
              <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete agent</ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'logs' ? (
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

export default AgentsConsole;
