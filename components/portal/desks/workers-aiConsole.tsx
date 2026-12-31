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
  gatewayPending,
  listCatalog,
  loadAiGatewayProbe,
  matchesQuery,
  metaText,
  saveCatalogFields,
  sendJson,
  text,
  type AiGatewayProbe,
  type CatalogEvent,
  type CatalogResource,
} from '@/lib/portal/desks/ai-storage-http';

const KIND = 'workers-ai';
const PATH = '/portal/desk/workers-ai';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm';
const areaClass = 'min-h-[6rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm';

export function WorkersAiConsole({ leaf }: { leaf?: string }) {
  const contract = deskContractById(KIND);
  const activeLeaf = leaf || 'overview';
  const [rows, setRows] = useState<CatalogResource[]>([]);
  const [events, setEvents] = useState<CatalogEvent[]>([]);
  const [probe, setProbe] = useState<AiGatewayProbe | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [prompt, setPrompt] = useState('');
  const [completion, setCompletion] = useState('');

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

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => rows.filter((row) => matchesQuery(`${row.name} ${metaText(row.metadata, 'model')} ${row.status}`, search)),
    [rows, search],
  );
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setModel(metaText(selected.metadata, 'model'));
    setEnvironment(selected.environment || metaText(selected.metadata, 'environment', 'production'));
    setPrompt(metaText(selected.metadata, 'promptNote'));
  }, [selected]);

  async function loadEvents() {
    if (!selected) return;
    const result = await catalogAction(KIND, selected.id, 'logs');
    if (result.error) setError(result.error);
    setEvents(result.events);
  }

  useEffect(() => {
    if (activeLeaf === 'logs') void loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLeaf, selected?.id]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createCatalog({
      kind: KIND,
      name: name.trim(),
      environment,
      metadata: { model: model.trim() || probe?.models[0] || 'recorded-model', environment, promptNote: '' },
    });
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setName('');
    setNotice('Model binding recorded.');
    await load();
  }

  async function saveModel() {
    if (!selected) return;
    setBusy(true);
    const result = await saveCatalogFields(KIND, selected.id, { model, environment });
    setBusy(false);
    if (result.error) setError(result.error);
    else setNotice('Model binding saved.');
    await load();
  }

  async function runPlayground() {
    if (!selected) return;
    setBusy(true);
    setCompletion('');
    await catalogAction(KIND, selected.id, 'run', { promptNote: prompt });
    await saveCatalogFields(KIND, selected.id, { promptNote: prompt });
    if (!probe?.playgroundAvailable) {
      setBusy(false);
      setError(probe?.playgroundDetail || probeError || 'Completions stay unavailable until the gateway probe succeeds.');
      await load();
      return;
    }
    const result = await sendJson('/api/cloud/ai-gateway', 'POST', {
      action: 'test_prompt',
      prompt: prompt.trim(),
      model: model || probe.models[0],
    });
    setBusy(false);
    if (gatewayPending(result.json) || !result.ok) {
      setError(result.error || 'The completion was not returned.');
      await load();
      return;
    }
    setCompletion(text(dataOf(result.json).response));
    setNotice(`Answered by ${text(dataOf(result.json).model, 'model')}.`);
    await load();
  }

  async function remove(row: CatalogResource) {
    if (!window.confirm(`Delete binding ${row.name}?`)) return;
    const result = await deleteCatalog(row.id);
    if (result.error) setError(result.error);
    await load();
  }

  if (!contract) return <ConsoleEmpty title="Unknown desk" hint="Workers AI is not on this portal." />;
  if (!contract.leaves.some((item) => item.id === activeLeaf) && activeLeaf !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Workers AI. Use the desk tabs to open a listed leaf." />;
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={contract.label}
        description={contract.summary}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: `/portal/hub/${contract.group}`, label: contract.group },
          { label: contract.label },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={Boolean(probe?.operational)}
        provider="AI gateway"
        detail={probe?.detail || probeError || 'Model bindings stay on this account. Completions run after the gateway probe succeeds.'}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Bindings" value={loading ? null : rows.length} />
        <HonestMeter label="Probe" value={probe?.status || null} />
        <HonestMeter label="Models listed" value={probe ? probe.models.length : null} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs items={contract.leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Workers AI" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing Workers AI…</p> : null}

      {activeLeaf === 'overview' || activeLeaf === 'models' ? (
        <div className="space-y-3 rounded border border-hairline p-3">
          <p className="text-sm font-medium">Record model binding</p>
          <p className="text-xs text-text-muted-v4">Bindings are stored on this account. Completions stay closed until the AI gateway probe succeeds.</p>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="grid gap-1 text-xs text-text-muted-v4">Name<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="grid gap-1 text-xs text-text-muted-v4">
              Model
              <select className={inputClass} value={model} onChange={(e) => setModel(e.target.value)}>
                <option value="">Recorded model</option>
                {(probe?.models || []).map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>Record binding</ConsoleBtn>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search bindings" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No model bindings" hint="Record a binding to keep model and prompt notes on this account." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr><th className="p-2">Name</th><th className="p-2">Model</th><th className="p-2">Status</th><th className="p-2">Last run</th></tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2">{metaText(row.metadata, 'model', '—')}</td>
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
              {(activeLeaf === 'models' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
                <div className="space-y-2">
                  <label className="grid gap-1 text-xs text-text-muted-v4">Model<input className={inputClass} value={model} onChange={(e) => setModel(e.target.value)} /></label>
                  <label className="grid gap-1 text-xs text-text-muted-v4">Environment<input className={inputClass} value={environment} onChange={(e) => setEnvironment(e.target.value)} /></label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveModel()}>Save model</ConsoleBtn>
                </div>
              ) : null}
              {activeLeaf === 'playground' ? (
                <div className="space-y-2">
                  <p className="text-xs text-text-muted-v4">{probe?.playgroundDetail || 'Completions run after the gateway probe succeeds.'}</p>
                  <textarea className={areaClass} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
                  <ConsoleBtn variant="primary" disabled={busy || !prompt.trim()} onClick={() => void runPlayground()}>
                    {probe?.playgroundAvailable ? 'Run completion' : 'Record run'}
                  </ConsoleBtn>
                  {!probe?.playgroundAvailable ? <ConsoleEmpty title="Completion unavailable" hint={probe?.playgroundDetail || 'The gateway probe has not succeeded.'} /> : null}
                  {completion ? <pre className="overflow-x-auto rounded border border-hairline p-2 text-xs whitespace-pre-wrap">{completion}</pre> : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void catalogAction(KIND, selected.id, selected.status === 'disabled' ? 'enable' : 'disable').then(() => load())}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove(selected)}>Delete</ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'logs' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Inference logs</p>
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

export default WorkersAiConsole;
