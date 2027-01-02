'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { LeafShell, LeafTable, Field, Unsupported, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { DEFAULT_WORKER_SCRIPT } from '@/lib/workers/inventory';
import { ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { parseWorkerMeterRows, parseWorkerMeters, WorkerMetersPanel } from '@/components/health/WorkerMetersPanel';
import { adapterConnected, asRecord } from '@/lib/portal/desks/compute-http';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { WorkersTriggersLeaf } from '@/components/portal/leaves/WorkersTriggersLeaf';

const HONESTY =
  'Scripts invoke at /w/<name>/ on this deployment. Bindings and triggers are stored on the worker record. Isolate fleets are not attached.';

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
  const [attachable, setAttachable] = useState<Record<string, unknown>[]>([]);
  const [bindingsDetail, setBindingsDetail] = useState('');
  const [bindingType, setBindingType] = useState('kv_namespace');
  const [bindingName, setBindingName] = useState('');
  const [bindingResource, setBindingResource] = useState('');
  const [customHostname, setCustomHostname] = useState('');
  const [variables, setVariables] = useState<Record<string, unknown>[]>([]);
  const [varKey, setVarKey] = useState('');
  const [varValue, setVarValue] = useState('');
  const [varSecret, setVarSecret] = useState(true);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });

  const filtered = useMemo(
    () => workers.filter((row) => matchesQuery(`${text(row.name)} ${text(row.route)} ${text(row.inventoryStatusLabel)}`, search)),
    [workers, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const attachableForType = attachable.filter((row) => text(row.kind) === bindingType);

  useEffect(() => {
    if (leaf === 'logs') void loadLogs(selected ? text(selected.id) : undefined);
    if (
      (leaf === 'deployments' ||
        leaf === 'settings' ||
        leaf === 'overview' ||
        leaf === 'routes' ||
        leaf === 'domains' ||
        leaf === 'variables') &&
      selected
    ) {
      void loadDetail(text(selected.id));
    }
    if (leaf === 'bindings' && selected) {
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
      setCustomHostname(text(worker.customHostname));
      setVariables(asList(worker.variables));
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
      setAttachable([]);
      return;
    }
    const next = dataOf(result.json);
    setBindings(asList(next.bindings));
    setAttachable(asList(next.attachable));
    setBindingsDetail(text(asRecord(next.bindingsRuntime).detail));
    const resources = asList(next.attachable);
    const firstOfType = resources.find((row) => text(row.kind) === bindingType);
    if (firstOfType && !bindingResource) setBindingResource(text(firstOfType.id) || text(firstOfType.name));
  }

  async function saveWorker(
    action: 'create_worker' | 'update_worker' | 'deploy_worker',
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
  ) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions(
        {
          action,
          name: name.trim(),
          route: route.trim() || undefined,
          script,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => saveWorker(action, next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The worker write is waiting for approval on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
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

  async function setStatus(
    id: string,
    resume: boolean,
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
  ) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions(
        {
          action: resume ? 'resume_worker' : 'suspend_worker',
          id,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => setStatus(id, resume, next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The worker status change is waiting for approval on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(resume ? 'Worker marked recorded.' : 'Worker marked suspended.');
    await state.load();
  }

  async function remove(id: string, tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!tokens && !window.confirm('Delete this worker?')) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/workers?id=${encodeURIComponent(id)}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => remove(id, next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The worker delete is waiting for staff approval on this leaf.', 'Purchase the Workers plan before deleting a worker.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Worker inventory deleted.'));
    await state.load();
  }

  async function saveRoute(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions(
        { action: 'save_route', id: text(selected.id), name: text(selected.name), route: route.trim() },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => saveRoute(next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The route save is waiting for confirmation on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Route saved.'));
    await loadDetail(text(selected.id));
    await state.load();
  }

  async function saveHostname(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions(
        { action: 'save_hostname', id: text(selected.id), name: text(selected.name), hostname: customHostname.trim() || null },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => saveHostname(next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The hostname save is waiting for confirmation on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Hostname saved.'));
    await loadDetail(text(selected.id));
    await state.load();
  }

  async function saveVariable(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions(
        {
          action: 'save_variable',
          id: text(selected.id),
          name: text(selected.name),
          key: varKey.trim(),
          value: varValue,
          secret: varSecret,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => saveVariable(next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The variable save is waiting for confirmation on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    setVarValue('');
    state.setNotice(text(dataOf(result.json).message, 'Variable saved.'));
    await loadDetail(text(selected.id));
  }

  async function deleteVariable(key: string, tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/workers',
      'POST',
      withGatewayOptions({ action: 'delete_variable', id: text(selected.id), name: text(selected.name), key }, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteVariable(key, next))) return;
    if (!result.ok || result.status === 202) {
      const message = mutationError(result, 'The variable delete is waiting for staff approval on this leaf.', 'Purchase the Workers plan before changing this desk.');
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Variable removed.'));
    await loadDetail(text(selected.id));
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
    <>
    {gateway.modal}
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Workers', value: workers.length },
        { label: 'Suspended', value: workers.filter((row) => text(row.inventoryStatus) === 'suspended').length },
        { label: 'Requests 24h', value: typeof meters.requests24h === 'number' ? meters.requests24h : 'Unavailable' },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={adapterConnected(backend)}
        provider="Workerd adapter"
        detail={text(backend.detail, 'Scripts still invoke at /w/<name>/ on this deployment.')}
      />

      {leaf === 'metrics' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            Requests 24h, latency, and error rate count stored /w/ invocation logs on this control plane. A missing
            sample stays Unavailable. WAF hit counts stay unpublished.
          </p>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter workers" />
          <WorkerMetersPanel
            meters={parseWorkerMeters({ meters })}
            workers={parseWorkerMeterRows({ workers: filtered })}
            loading={state.loading}
            error={state.error}
            emptyHint="Empty stays empty until this account stores a worker and a /w/ invocation writes a log row."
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

      {leaf === 'routes' ? (
        <div className="space-y-3">
          {!selected ? (
            <Unsupported title="No worker route to edit" hint="Create a worker, then save the path pattern stored on this record." />
          ) : (
            <>
              <select
                className={inputClass}
                value={text(selected.id)}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  void loadDetail(event.target.value);
                }}
              >
                {filtered.map((row) => (
                  <option key={text(row.id)} value={text(row.id)}>
                    {text(row.name)}
                  </option>
                ))}
              </select>
              <LeafTable
                columns={['Worker', 'Stored route', 'Invoke URL']}
                rows={filtered.map((row) => ({
                  id: text(row.id),
                  cells: [text(row.name), text(row.route, '—'), `/w/${text(row.name)}/`],
                }))}
                emptyTitle="No workers"
                emptyHint="Create a worker to store a route."
              />
              <Field label="Route pattern">
                <input className={inputClass} value={route} onChange={(event) => setRoute(event.target.value)} placeholder="/office-api/*" />
              </Field>
              <ConsoleBtn variant="primary" disabled={state.busy || gateway.busy} onClick={() => void saveRoute()}>
                {state.busy ? 'Saving route…' : 'Save route'}
              </ConsoleBtn>
              <p className="text-xs text-text-muted-v4">The stored pattern is inventory. Requests still invoke at /w/{text(selected.name)}/ on this deployment.</p>
            </>
          )}
        </div>
      ) : null}

      {leaf === 'domains' ? (
        <div className="space-y-3">
          {!selected ? (
            <Unsupported title="No worker hostname to store" hint="Create a worker, then record a custom hostname." />
          ) : (
            <>
              <select
                className={inputClass}
                value={text(selected.id)}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  void loadDetail(event.target.value);
                }}
              >
                {filtered.map((row) => (
                  <option key={text(row.id)} value={text(row.id)}>
                    {text(row.name)}
                  </option>
                ))}
              </select>
              <LeafTable
                columns={['Worker', 'Stored hostname', 'Invoke URL']}
                rows={filtered.map((row) => ({
                  id: text(row.id),
                  cells: [
                    text(row.name),
                    text(row.id) === text(selected.id) ? customHostname || '—' : text(row.customHostname, '—'),
                    `/w/${text(row.name)}/`,
                  ],
                }))}
                emptyTitle="No workers"
                emptyHint="Create a worker before storing a hostname."
              />
              <Field label="Custom hostname">
                <input
                  className={inputClass}
                  value={customHostname}
                  onChange={(event) => setCustomHostname(event.target.value)}
                  placeholder="api.example.com"
                />
              </Field>
              <ConsoleBtn variant="primary" disabled={state.busy || gateway.busy} onClick={() => void saveHostname()}>
                {state.busy ? 'Saving hostname…' : 'Save hostname'}
              </ConsoleBtn>
              <p className="text-xs text-text-muted-v4">A stored hostname is inventory. Public DNS still follows nameserver delegation.</p>
            </>
          )}
        </div>
      ) : null}

      {leaf === 'variables' ? (
        <div className="space-y-3">
          {!selected ? (
            <Unsupported title="No worker variables" hint="Create a worker, then add environment variables for /w/ invoke." />
          ) : (
            <>
              <select
                className={inputClass}
                value={text(selected.id)}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  void loadDetail(event.target.value);
                }}
              >
                {filtered.map((row) => (
                  <option key={text(row.id)} value={text(row.id)}>
                    {text(row.name)}
                  </option>
                ))}
              </select>
              <p className="text-sm text-text-secondary-v4">Values are write-only after save. /w/{text(selected.name)}/ invoke receives these names in env.</p>
              <LeafTable
                columns={['Name', 'Secret', 'Stored', '']}
                rows={variables.map((row) => ({
                  id: text(row.key),
                  cells: [
                    text(row.key),
                    row.secret ? 'yes' : 'no',
                    row.hasValue ? 'yes' : 'no',
                    <ConsoleBtn key={`${text(row.key)}-del`} variant="danger" disabled={state.busy || gateway.busy} onClick={() => void deleteVariable(text(row.key))}>
                      Delete
                    </ConsoleBtn>,
                  ],
                }))}
                emptyTitle="No variables"
                emptyHint="Add a variable to pass it into this worker."
              />
              <div className="grid gap-2 md:grid-cols-3">
                <Field label="Name">
                  <input className={inputClass} value={varKey} onChange={(event) => setVarKey(event.target.value)} placeholder="API_TOKEN" />
                </Field>
                <Field label="Value">
                  <input className={inputClass} type="password" autoComplete="new-password" value={varValue} onChange={(event) => setVarValue(event.target.value)} />
                </Field>
                <Field label="Secret">
                  <select className={inputClass} value={varSecret ? 'yes' : 'no'} onChange={(event) => setVarSecret(event.target.value === 'yes')}>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </Field>
              </div>
              <ConsoleBtn variant="primary" disabled={!varKey.trim() || state.busy || gateway.busy} onClick={() => void saveVariable()}>
                {state.busy ? 'Saving…' : 'Save variable'}
              </ConsoleBtn>
            </>
          )}
        </div>
      ) : null}

      {leaf === 'triggers' ? (
        <WorkersTriggersLeaf
          workers={workers}
          listLoading={state.loading}
          busy={state.busy}
          setBusy={state.setBusy}
          setError={state.setError}
          setNotice={state.setNotice}
        />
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
                disabled={state.busy || gateway.busy || !name.trim()}
                onClick={() => void saveWorker(selected && text(selected.name) === name.trim() ? 'update_worker' : 'create_worker')}
              >
                {state.busy
                  ? 'Saving worker…'
                  : selected && text(selected.name) === name.trim()
                    ? 'Save script'
                    : 'Deploy worker'}
              </ConsoleBtn>
              {selected ? (
                <>
                  <ConsoleBtn disabled={state.busy || gateway.busy} onClick={() => void invoke(text(selected.name))}>
                    Invoke
                  </ConsoleBtn>
                  <ConsoleBtn
                    disabled={state.busy || gateway.busy}
                    onClick={() => void setStatus(text(selected.id), text(selected.inventoryStatus) === 'suspended')}
                  >
                    {text(selected.inventoryStatus) === 'suspended' ? 'Resume' : 'Suspend'}
                  </ConsoleBtn>
                  <ConsoleBtn variant="danger" disabled={state.busy || gateway.busy} onClick={() => void remove(text(selected.id))}>
                    {state.busy ? 'Deleting…' : 'Delete'}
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
    </>
  );
}

function asRecordWorker(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
