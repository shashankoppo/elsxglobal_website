'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { LeafShell, LeafTable, Field, Unsupported, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { DEFAULT_WORKER_SCRIPT } from '@/lib/workers/inventory';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { adapterConnected, asRecord, gatewayPending } from '@/lib/portal/desks/compute-http';

const HONESTY =
  'Scripts invoke at /w/<name>/ on this deployment. Bindings and triggers are stored on the worker record. Isolate fleets are not attached.';

const LEAVES = [
  { id: 'overview', href: '/portal/cloud/workers', label: 'Overview' },
  { id: 'deployments', href: '/portal/cloud/workers/deployments', label: 'Deployments' },
  { id: 'metrics', href: '/portal/cloud/workers/metrics', label: 'Metrics' },
  { id: 'logs', href: '/portal/cloud/workers/logs', label: 'Logs' },
  { id: 'bindings', href: '/portal/cloud/workers/bindings', label: 'Bindings' },
  { id: 'triggers', href: '/portal/cloud/workers/triggers', label: 'Triggers' },
  { id: 'settings', href: '/portal/cloud/workers/settings', label: 'Settings' },
];

export function WorkersLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/workers', '/api/cloud/workers');
  const data = dataOf(state.payload);
  const workers = asList(data.workers);
  const backend = asRecord(data.backend);
  const meters = asRecord(data.meters);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [route, setRoute] = useState('');
  const [script, setScript] = useState(DEFAULT_WORKER_SCRIPT);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [bindings, setBindings] = useState<Record<string, unknown>[]>([]);
  const [triggers, setTriggers] = useState<Record<string, unknown>[]>([]);
  const [attachable, setAttachable] = useState<Record<string, unknown>[]>([]);
  const [bindingsDetail, setBindingsDetail] = useState('');
  const [triggersDetail, setTriggersDetail] = useState('');
  const [bindingType, setBindingType] = useState('kv_namespace');
  const [bindingName, setBindingName] = useState('');
  const [bindingResource, setBindingResource] = useState('');
  const [triggerType, setTriggerType] = useState('cron');
  const [triggerName, setTriggerName] = useState('');
  const [cronExpr, setCronExpr] = useState('0 * * * *');
  const [triggerQueue, setTriggerQueue] = useState('');

  const filtered = useMemo(
    () => workers.filter((row) => matchesQuery(`${text(row.name)} ${text(row.route)} ${text(row.inventoryStatusLabel)}`, search)),
    [workers, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const attachableForType = attachable.filter((row) => text(row.kind) === bindingType);
  const queuesOnAccount = attachable.filter((row) => text(row.kind) === 'queue');

  useEffect(() => {
    if (leaf === 'logs') void loadLogs(selected ? text(selected.id) : undefined);
    if ((leaf === 'deployments' || leaf === 'settings' || leaf === 'overview' || leaf === 'triggers') && selected) {
      void loadDetail(text(selected.id));
    }
    if ((leaf === 'bindings' || leaf === 'triggers') && selected) {
      void loadBindingsAndTriggers(text(selected.id));
    }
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

  async function loadBindingsAndTriggers(id: string) {
    const result = await getJson(
      `/api/cloud/workers?bindings=1&triggers=1&attachable=1&id=${encodeURIComponent(id)}`,
    );
    if (!result.ok) {
      state.setError(result.error);
      setBindings([]);
      setTriggers([]);
      setAttachable([]);
      return;
    }
    const next = dataOf(result.json);
    setBindings(asList(next.bindings));
    setTriggers(asList(next.triggers));
    setAttachable(asList(next.attachable));
    setBindingsDetail(text(asRecord(next.bindingsRuntime).detail));
    setTriggersDetail(text(asRecord(next.triggersRuntime).detail));
    const resources = asList(next.attachable);
    const firstOfType = resources.find((row) => text(row.kind) === bindingType);
    if (firstOfType && !bindingResource) setBindingResource(text(firstOfType.id) || text(firstOfType.name));
    const firstQueue = resources.find((row) => text(row.kind) === 'queue');
    if (firstQueue && !triggerQueue) setTriggerQueue(text(firstQueue.id) || text(firstQueue.name));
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
    if (gatewayPending(result.json)) {
      state.setError('This change needs confirmation. Open the Workers overview to approve it.');
      return;
    }
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Worker inventory saved.'));
    await state.load();
  }

  async function bindWorker() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'bind_worker',
      workerId: text(selected.id),
      type: bindingType,
      bindingName: bindingName.trim(),
      resource: bindingResource.trim(),
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Binding stored on this worker.'));
    setBindingName('');
    await loadBindingsAndTriggers(text(selected.id));
  }

  async function unbindWorker(bindingId: string) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/workers?id=${encodeURIComponent(text(selected.id))}&binding=${encodeURIComponent(bindingId)}`,
      'DELETE',
    );
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Binding removed.'));
    await loadBindingsAndTriggers(text(selected.id));
  }

  async function saveTrigger() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: 'create_trigger',
      workerId: text(selected.id),
      type: triggerType,
      triggerName: triggerName.trim() || undefined,
      cron: triggerType === 'cron' ? cronExpr.trim() : undefined,
      queue: triggerType === 'queue' ? triggerQueue.trim() : undefined,
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Trigger stored, not scheduled.'));
    setTriggerName('');
    await loadBindingsAndTriggers(text(selected.id));
  }

  async function removeTrigger(triggerId: string) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/workers?id=${encodeURIComponent(text(selected.id))}&trigger=${encodeURIComponent(triggerId)}`,
      'DELETE',
    );
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    state.setNotice(text(dataOf(result.json).notice, 'Trigger record removed.'));
    await loadBindingsAndTriggers(text(selected.id));
  }

  async function setStatus(id: string, resume: boolean) {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/workers', 'POST', {
      action: resume ? 'resume_worker' : 'suspend_worker',
      id,
    });
    state.setBusy(false);
    if (gatewayPending(result.json)) {
      state.setError('This change needs confirmation. Open the Workers overview to approve it.');
      return;
    }
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function remove(id: string) {
    state.setBusy(true);
    const result = await sendJson(`/api/cloud/workers?id=${encodeURIComponent(id)}`, 'DELETE');
    state.setBusy(false);
    if (gatewayPending(result.json)) {
      state.setError('This delete needs confirmation. Open the Workers overview to approve it.');
      return;
    }
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function invoke(workerName: string) {
    state.setBusy(true);
    try {
      const res = await fetch(`/w/${encodeURIComponent(workerName)}/`);
      const body = await res.text();
      state.setNotice(`Invoke ${res.status}: ${body.slice(0, 240) || 'empty body'}`);
    } catch {
      state.setError('The invoke URL could not be reached.');
    } finally {
      state.setBusy(false);
    }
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
      <ConsoleTabs items={LEAVES.map((item) => ({ href: item.href, label: item.label, active: item.id === leaf }))} />
      <ProviderStatusBanner
        connected={adapterConnected(backend)}
        provider="Workerd adapter"
        detail={text(backend.detail, 'Scripts still invoke at /w/<name>/ on this deployment.')}
      />

      {leaf === 'metrics' ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <HonestMeter label="Requests 24h" value={meters.requests24h as number | null} />
            <HonestMeter label="Latency" value={meters.latencyMs as number | null} />
            <HonestMeter label="Error rate" value={meters.errorRate as number | null} />
          </div>
          <Unsupported
            title="Request meters are not published"
            hint="The workers API stores inventory. requests24h, latency, and error rate stay unpublished until a runtime meter writes them."
          />
        </div>
      ) : null}

      {leaf === 'bindings' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            {bindingsDetail ||
              'Bindings are stored on the worker record. /w/<name>/ invoke does not pass env or bindings into the script until the invoke path loads them.'}
          </p>
          {!selected ? (
            <Unsupported title="No worker to bind" hint="Create a worker, then attach a KV namespace, queue, or secret name." />
          ) : (
            <>
              <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers">
                <select
                  className={inputClass}
                  value={text(selected.id)}
                  onChange={(event) => {
                    setSelectedId(event.target.value);
                    void loadBindingsAndTriggers(event.target.value);
                  }}
                >
                  {filtered.map((row) => (
                    <option key={text(row.id)} value={text(row.id)}>
                      {text(row.name)}
                    </option>
                  ))}
                </select>
              </ConsoleToolbar>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Type">
                  <select
                    className={inputClass}
                    value={bindingType}
                    onChange={(event) => {
                      const next = event.target.value;
                      setBindingType(next);
                      const match = attachable.find((row) => text(row.kind) === next);
                      setBindingResource(match ? text(match.id) || text(match.name) : '');
                    }}
                  >
                    <option value="kv_namespace">KV namespace</option>
                    <option value="queue">Queue</option>
                    <option value="secret">Secret name</option>
                  </select>
                </Field>
                <Field label="Binding name">
                  <input
                    className={inputClass}
                    value={bindingName}
                    onChange={(event) => setBindingName(event.target.value)}
                    placeholder="MY_KV"
                  />
                </Field>
                <Field label="Target on this account">
                  <select
                    className={inputClass}
                    value={bindingResource}
                    onChange={(event) => setBindingResource(event.target.value)}
                  >
                    <option value="">Select a resource</option>
                    {attachableForType.map((row) => (
                      <option key={text(row.id)} value={text(row.id) || text(row.name)}>
                        {text(row.name)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || !bindingName.trim() || !bindingResource.trim()}
                onClick={() => void bindWorker()}
              >
                Store binding
              </ConsoleBtn>
              <LeafTable
                columns={['Name', 'Type', 'Target', 'Stored', '']}
                rows={bindings
                  .filter((row) => matchesQuery(`${text(row.name)} ${text(row.type)} ${text(row.resource)}`, search))
                  .map((row) => ({
                    id: text(row.id),
                    cells: [
                      text(row.name),
                      text(row.type),
                      text(row.resourceName, text(row.resource)),
                      text(row.createdAt, '—'),
                      <ConsoleBtn key={text(row.id)} disabled={state.busy} onClick={() => void unbindWorker(text(row.id))}>
                        Remove
                      </ConsoleBtn>,
                    ],
                  }))}
                emptyTitle="No stored bindings"
                emptyHint="Attach a KV namespace, queue, or secret name. Secret values are not stored on the worker."
              />
            </>
          )}
        </div>
      ) : null}

      {leaf === 'triggers' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            {triggersDetail ||
              'Each worker answers at /w/<name>/ on this deployment. Cron and queue trigger records are stored, not scheduled.'}
          </p>
          {!selected ? (
            <Unsupported title="No worker for triggers" hint="Create a worker, then store a cron or queue trigger record." />
          ) : (
            <>
              <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers">
                <select
                  className={inputClass}
                  value={text(selected.id)}
                  onChange={(event) => {
                    setSelectedId(event.target.value);
                    void loadBindingsAndTriggers(event.target.value);
                  }}
                >
                  {filtered.map((row) => (
                    <option key={text(row.id)} value={text(row.id)}>
                      {text(row.name)}
                    </option>
                  ))}
                </select>
              </ConsoleToolbar>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Type">
                  <select className={inputClass} value={triggerType} onChange={(event) => setTriggerType(event.target.value)}>
                    <option value="cron">Cron</option>
                    <option value="queue">Queue</option>
                  </select>
                </Field>
                <Field label="Trigger name">
                  <input
                    className={inputClass}
                    value={triggerName}
                    onChange={(event) => setTriggerName(event.target.value)}
                    placeholder={triggerType === 'cron' ? 'hourly' : 'queue-orders'}
                  />
                </Field>
                {triggerType === 'cron' ? (
                  <Field label="Cron expression">
                    <input
                      className={inputClass}
                      value={cronExpr}
                      onChange={(event) => setCronExpr(event.target.value)}
                      placeholder="0 * * * *"
                    />
                  </Field>
                ) : (
                  <Field label="Queue on this account">
                    <select
                      className={inputClass}
                      value={triggerQueue}
                      onChange={(event) => setTriggerQueue(event.target.value)}
                    >
                      <option value="">Select a queue</option>
                      {queuesOnAccount.map((row) => (
                        <option key={text(row.id)} value={text(row.id) || text(row.name)}>
                          {text(row.name)}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || (triggerType === 'cron' ? !cronExpr.trim() : !triggerQueue.trim())}
                onClick={() => void saveTrigger()}
              >
                Store trigger
              </ConsoleBtn>
              <LeafTable
                columns={['Name', 'Type', 'Schedule or queue', 'Status', 'Invoke path', '']}
                rows={triggers
                  .filter((row) => matchesQuery(`${text(row.name)} ${text(row.type)} ${text(row.scheduleOrResource)}`, search))
                  .map((row) => ({
                    id: text(row.id),
                    cells: [
                      text(row.name),
                      text(row.type),
                      text(row.resourceName, text(row.scheduleOrResource)),
                      text(row.statusLabel, 'Stored, not scheduled'),
                      <Link key={text(row.id)} className="text-signal" href={`/w/${text(selected.name)}/`} target="_blank">
                        /w/{text(selected.name)}/
                      </Link>,
                      <ConsoleBtn key={`rm-${text(row.id)}`} disabled={state.busy} onClick={() => void removeTrigger(text(row.id))}>
                        Remove
                      </ConsoleBtn>,
                    ],
                  }))}
                emptyTitle="No stored triggers"
                emptyHint="Store a cron expression or queue name. This desk does not fire cron or consume queues."
              />
              <LeafTable
                columns={['Worker', 'Invoke path', 'Runtime']}
                rows={filtered.map((row) => ({
                  id: text(row.id),
                  cells: [
                    text(row.name),
                    <Link key={text(row.id)} className="text-signal" href={`/w/${text(row.name)}/`} target="_blank">
                      /w/{text(row.name)}/
                    </Link>,
                    text(row.runtimeStatusLabel, 'inventory'),
                  ],
                }))}
                emptyTitle="No worker routes"
                emptyHint="Create a worker to record a route on this deployment."
              />
            </>
          )}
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
                  text(row.route, `/w/${text(row.name)}/`),
                  text(row.scriptBytes, '—'),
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
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || !name.trim()}
                onClick={() => void saveWorker(selected && text(selected.name) === name.trim() ? 'update_worker' : 'create_worker')}
              >
                {selected && text(selected.name) === name.trim() ? 'Save script' : 'Deploy worker'}
              </ConsoleBtn>
              {selected ? (
                <>
                  <ConsoleBtn disabled={state.busy} onClick={() => void invoke(text(selected.name))}>
                    Invoke
                  </ConsoleBtn>
                  <ConsoleBtn
                    disabled={state.busy}
                    onClick={() => void setStatus(text(selected.id), text(selected.inventoryStatus) === 'suspended')}
                  >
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
                Stored limits: memory {text(detail.memoryLimitMb, '128')} MB · CPU {text(detail.cpuLimitMs, '50')} ms · updated{' '}
                {text(detail.updatedAt, '—')}. These are inventory fields, not live usage.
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
