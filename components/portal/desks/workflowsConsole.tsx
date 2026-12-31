'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { CONTACT } from '@/lib/contact';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { parseWorkflowDefinition } from '@/lib/compute/workflow-steps';
import {
  actionComputeCatalog,
  createComputeCatalog,
  deleteComputeCatalog,
  listComputeCatalog,
  metaText,
  readWorkflowLastRun,
  runWorkflowSteps,
  type ComputeCatalogEvent,
  type ComputeCatalogRow,
  type WorkflowStepResult,
} from '@/lib/portal/desks/compute-catalog';

const KIND = 'workflows' as const;
const HONESTY =
  'Stored step lists run sequentially on this deployment against account durable-object state.';
const DEFAULT_DEFINITION = 'echo start\necho done';

export function WorkflowsConsole({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const known = leaf === 'overview' || leaves.some((item) => item.id === leaf);
  const [rows, setRows] = useState<ComputeCatalogRow[]>([]);
  const [events, setEvents] = useState<ComputeCatalogEvent[]>([]);
  const [lastSteps, setLastSteps] = useState<WorkflowStepResult[]>([]);
  const [lastOutput, setLastOutput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [definition, setDefinition] = useState(DEFAULT_DEFINITION);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listComputeCatalog(KIND);
    if (!result.ok) {
      setRows([]);
      setError(result.error || 'Workflows could not be loaded.');
    } else {
      setRows(result.rows);
      setError('');
      setSelectedId((prev) => prev || result.rows[0]?.id || '');
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/desk/workflows', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => [row.name, row.status, metaText(row.metadata, 'definition')].some((value) => value.toLowerCase().includes(q)));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const parsed = parseWorkflowDefinition(definition);

  useEffect(() => {
    if (!selected) return;
    setDefinition(metaText(selected.metadata, 'definition', DEFAULT_DEFINITION));
    setEnvironment(selected.environment || metaText(selected.metadata, 'environment', 'production'));
  }, [selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createComputeCatalog(KIND, {
      name: name.trim(),
      environment: environment.trim() || 'production',
      metadata: { definition, environment: environment.trim() || 'production' },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The workflow was not saved.');
      return;
    }
    setName('');
    setNotice('Workflow recorded.');
    await load();
  }

  async function run(action: string, payload?: Record<string, unknown>) {
    if (!selected) return false;
    setBusy(true);
    const result = await actionComputeCatalog(KIND, selected.id, action, payload);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The desk action was not saved.');
      return false;
    }
    if (result.events.length) setEvents(result.events);
    setNotice('Saved.');
    await load();
    return true;
  }

  async function runSteps() {
    if (!selected) return;
    setBusy(true);
    const saved = await actionComputeCatalog(KIND, selected.id, 'settings', { key: 'definition', value: definition });
    if (!saved.ok) {
      setBusy(false);
      setError(saved.error || 'The definition was not saved.');
      return;
    }
    const result = await runWorkflowSteps(selected.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The workflow did not run.');
      setLastSteps([]);
      setLastOutput('');
      return;
    }
    setLastSteps(result.steps);
    setLastOutput(result.output);
    setNotice(result.status === 'succeeded' ? 'Workflow steps completed.' : 'Workflow stopped on a failed step.');
    await load();
    await loadLogs();
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete workflow ${selected.name}?`)) return;
    setBusy(true);
    const result = await deleteComputeCatalog(selected.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The record was not deleted.');
      return;
    }
    setSelectedId('');
    await load();
  }

  async function loadLogs() {
    if (!selected) return;
    const result = await actionComputeCatalog(KIND, selected.id, 'logs');
    if (!result.ok) {
      setError(result.error || 'Logs could not be loaded.');
      setEvents([]);
      return;
    }
    setEvents(result.events);
    const last = await readWorkflowLastRun(selected.id);
    if (last.ok && last.last) {
      setLastOutput(last.last.output == null ? '' : String(last.last.output));
      const steps = Array.isArray(last.last.steps) ? last.last.steps : [];
      setLastSteps(
        steps
          .filter((item) => item && typeof item === 'object')
          .map((item) => {
            const row = item as Record<string, unknown>;
            return {
              op: String(row.op || ''),
              detail: String(row.detail || ''),
              ok: Boolean(row.ok),
              output: row.output == null ? '' : String(row.output),
            };
          }),
      );
    }
  }

  useEffect(() => {
    if ((leaf === 'logs' || leaf === 'overview' || leaf === 'instances') && selected) void loadLogs();
    // Load desk events when logs, overview, or instances opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf, selected?.id]);

  if (!known) return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Workflows." />;

  const completed = rows.filter((row) => metaText(row.metadata, 'lastRunStatus') === 'succeeded').length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Workflows"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/compute', label: 'compute' },
          { label: 'Workflows' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ConsoleTabs
        items={(leaves.length ? leaves : [{ id: 'overview', href: '/portal/desk/workflows', label: 'Overview' }]).map((item) => ({
          href: item.href,
          label: item.label,
          active: item.id === leaf,
        }))}
      />
      <ProviderStatusBanner
        connected={false}
        provider="Workflow orchestrator"
        detail="Run executes the stored step list here: echo, do.put, do.get, do.delete, sleep. Durable-object keys are account state on this deployment."
      />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <HonestMeter label="Workflows" value={rows.length} />
        <HonestMeter label="Succeeded runs" value={completed} />
        <HonestMeter label="Success rate" value={null} />
        <HonestMeter label="Duration" value={null} />
      </div>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Workflows" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing workflows…</p> : null}
      <p className="text-[11px] text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · Help {CONTACT.email.support}
      </p>
      <p className="text-xs text-text-muted-v4">
        Step lines: echo TEXT · do.put CLASS KEY VALUE · do.get CLASS KEY · do.delete CLASS KEY · sleep MS
      </p>

      {(leaf === 'overview' || leaf === 'definitions') ? (
        <section className="rounded border border-hairline p-4 space-y-3">
          <h2 className="text-sm font-semibold">Record a workflow</h2>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="text-xs text-text-muted-v4">
              Name
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="text-xs text-text-muted-v4">
              Environment
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
            </label>
          </div>
          <label className="block text-xs text-text-muted-v4">
            Definition
            <textarea className="mt-1 min-h-[5rem] w-full rounded border border-hairline bg-background px-2 py-1 font-mono text-sm" value={definition} onChange={(e) => setDefinition(e.target.value)} />
          </label>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
            Record workflow
          </ConsoleBtn>
        </section>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workflows" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No workflows" hint="Record a definition to store it on this account." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Last run</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2 text-text-muted-v4">{metaText(row.metadata, 'lastRunStatus', '—')}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(leaf === 'definitions' || leaf === 'overview' || leaf === 'settings' || leaf === 'instances') && (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Definition
                    <textarea className="mt-1 min-h-[5rem] w-full rounded border border-hairline bg-background px-2 py-1 font-mono text-sm" value={definition} onChange={(e) => setDefinition(e.target.value)} />
                  </label>
                  <p className="text-xs text-text-muted-v4">
                    {parsed.ok ? `${parsed.steps.length} executable steps` : parsed.error}
                  </p>
                  <ConsoleBtn disabled={busy} onClick={() => void run('settings', { key: 'definition', value: definition })}>
                    Save definition
                  </ConsoleBtn>
                </div>
              )}
              {leaf === 'instances' || leaf === 'overview' ? (
                <div className="space-y-2">
                  <ConsoleBtn variant="primary" disabled={busy || selected.status === 'disabled' || !parsed.ok} onClick={() => void runSteps()}>
                    Run steps
                  </ConsoleBtn>
                  {lastOutput ? (
                    <pre className="overflow-x-auto rounded border border-hairline p-2 text-xs whitespace-pre-wrap">{lastOutput}</pre>
                  ) : (
                    <p className="text-xs text-text-muted-v4">No step output yet. Empty stays empty until a run completes.</p>
                  )}
                </div>
              ) : null}
              {leaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Environment
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
                  </label>
                  <ConsoleBtn disabled={busy} onClick={() => void run('settings', { key: 'environment', value: environment })}>
                    Save settings
                  </ConsoleBtn>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void run(selected.status === 'disabled' ? 'enable' : 'disable')}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'logs' || leaf === 'overview' || leaf === 'instances' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Workflow logs</p>
          {lastSteps.length > 0
            ? lastSteps.map((step, index) => (
                <div key={`${step.detail}-${index}`} className="rounded border border-hairline p-3 text-sm">
                  {(step.ok ? 'ok' : 'fail') + ' · ' + step.detail}
                  <span className="block text-xs text-text-muted-v4">{step.output}</span>
                </div>
              ))
            : null}
          {events.length === 0 && lastSteps.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change." />
          ) : (
            events.map((event, index) => (
              <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
                {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
                <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export default WorkflowsConsole;
