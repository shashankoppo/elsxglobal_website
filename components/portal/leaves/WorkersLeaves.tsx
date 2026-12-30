'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { LeafShell, LeafTable, Field, Unsupported, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { DEFAULT_WORKER_SCRIPT } from '@/lib/workers/inventory';

const HONESTY = 'Scripts invoke at /w/<name>/ on this deployment. Isolate fleets are not attached.';

export function WorkersLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/workers', '/api/cloud/workers');
  const data = dataOf(state.payload);
  const workers = asList(data.workers);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [route, setRoute] = useState('');
  const [script, setScript] = useState(DEFAULT_WORKER_SCRIPT);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  const filtered = useMemo(
    () => workers.filter((row) => matchesQuery(`${text(row.name)} ${text(row.route)} ${text(row.inventoryStatusLabel)}`, search)),
    [workers, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (leaf === 'logs') void loadLogs(selected ? text(selected.id) : undefined);
    if ((leaf === 'deployments' || leaf === 'settings' || leaf === 'overview') && selected) void loadDetail(text(selected.id));
    // Load stored logs or the selected worker when the leaf opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf, selected ? text(selected.id) : '', state.loading]);

  async function loadDetail(id: string) {
    const result = await getJson(`/api/cloud/workers?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setDetail(asRecordWorker(next.worker));
    setLogs(asList(next.logs));
    const worker = asRecordWorker(next.worker);
    if (worker) {
      setName(text(worker.name));
      setRoute(text(worker.route));
      setScript(text(worker.script, DEFAULT_WORKER_SCRIPT));
    }
  }

  async function loadLogs(id?: string) {
    const url = id ? `/api/cloud/workers?logs=1&id=${encodeURIComponent(id)}` : '/api/cloud/workers?logs=1';
    const result = await getJson(url);
    if (!result.ok) {
      state.setError(result.error);
      setLogs([]);
      return;
    }
    setLogs(asList(dataOf(result.json).logs));
  }

  async function saveWorker(action: 'create_worker' | 'update_worker' | 'deploy_worker') {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action,
      name: name.trim(),
      route: route.trim() || undefined,
      script,
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Worker inventory saved.'));
    await state.load();
  }

  async function setStatus(id: string, resume: boolean) {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: resume ? 'resume_worker' : 'suspend_worker',
      id,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function remove(id: string) {
    state.setBusy(true);
    const result = await sendJson(`/api/cloud/workers?id=${encodeURIComponent(id)}`, 'DELETE');
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Workers', value: workers.length },
        { label: 'Suspended', value: workers.filter((row) => text(row.inventoryStatus) === 'suspended').length },
      ]}
      onRefresh={() => void state.load()}
    >
      {leaf === 'metrics' ? (
        <Unsupported
          title="Request meters are not published"
          hint="The workers API stores inventory. requests24h, latency, and error rate stay unpublished until a runtime meter writes them."
        />
      ) : null}

      {leaf === 'bindings' ? (
        <Unsupported
          title="Bindings are not stored on this desk"
          hint="The workers session API deploys name, route, and script. KV, queue, and secret bindings are not attached yet."
        />
      ) : null}

      {leaf === 'triggers' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            Each worker answers at the stored route, defaulting to /w/&lt;name&gt;/. Cron and queue triggers are not attached.
          </p>
          <LeafTable
            columns={['Worker', 'Route', 'Runtime']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.route, `/w/${text(row.name)}/`), text(row.runtimeStatusLabel, 'inventory')],
            }))}
            emptyTitle="No worker routes"
            emptyHint="Create a worker to record a route on this deployment."
          />
        </div>
      ) : null}

      {leaf === 'logs' ? (
        <div className="space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers">
            <select
              className={inputClass}
              value={selected ? text(selected.id) : ''}
              onChange={(event) => {
                setSelectedId(event.target.value);
                void loadLogs(event.target.value);
              }}
            >
              <option value="">All workers</option>
              {workers.map((row) => (
                <option key={text(row.id)} value={text(row.id)}>
                  {text(row.name)}
                </option>
              ))}
            </select>
            <ConsoleBtn onClick={() => void loadLogs(selected ? text(selected.id) : undefined)}>Load logs</ConsoleBtn>
          </ConsoleToolbar>
          <LeafTable
            columns={['When', 'Level', 'Path', 'Status', 'Message']}
            rows={logs
              .filter((row) => matchesQuery(`${text(row.message)} ${text(row.path)} ${text(row.level)}`, search))
              .map((row, index) => ({
                id: text(row.id, String(index)),
                cells: [text(row.timestamp), text(row.level), text(row.path), text(row.statusCode, '—'), text(row.message)],
              }))}
            emptyTitle="No stored worker logs"
            emptyHint="Empty stays empty until a worker invocation writes a log row."
          />
        </div>
      ) : null}

      {leaf === 'deployments' || leaf === 'settings' || leaf === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
          <div className="space-y-3">
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers" />
            <LeafTable
              columns={['Name', 'Status', 'Route', 'Bytes']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  <button
                    key={text(row.id)}
                    type="button"
                    className="text-left font-medium"
                    onClick={() => {
                      setSelectedId(text(row.id));
                      void loadDetail(text(row.id));
                    }}
                  >
                    {text(row.name)}
                  </button>,
                  text(row.inventoryStatusLabel, text(row.inventoryStatus)),
                  text(row.route),
                  text(row.scriptBytes, '0'),
                ],
              }))}
              emptyTitle="No workers"
              emptyHint="Deploy a script to record a worker on this account."
            />
          </div>
          <div className="space-y-3 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="office-api" />
            </Field>
            <Field label="Route">
              <input className={inputClass} value={route} onChange={(event) => setRoute(event.target.value)} placeholder="/w/office-api/" />
            </Field>
            <Field label="Script">
              <textarea className={areaClass} value={script} onChange={(event) => setScript(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void saveWorker(selected ? 'update_worker' : 'create_worker')}>
                {selected && text(selected.name) === name.trim() ? 'Save script' : 'Deploy worker'}
              </ConsoleBtn>
              {selected ? (
                <>
                  <ConsoleBtn disabled={state.busy} onClick={() => void setStatus(text(selected.id), text(selected.inventoryStatus) === 'suspended')}>
                    {text(selected.inventoryStatus) === 'suspended' ? 'Resume' : 'Suspend'}
                  </ConsoleBtn>
                  <ConsoleBtn variant="danger" disabled={state.busy} onClick={() => void remove(text(selected.id))}>
                    Delete
                  </ConsoleBtn>
                </>
              ) : null}
            </div>
            {detail ? (
              <p className="text-xs text-text-muted-v4">
                Memory {text(detail.memoryLimitMb, '128')} MB · CPU {text(detail.cpuLimitMs, '50')} ms · updated {text(detail.updatedAt, '—')}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}

function asRecordWorker(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
