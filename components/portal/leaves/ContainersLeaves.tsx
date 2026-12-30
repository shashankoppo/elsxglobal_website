'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Namespace inventory is stored here. Orchestrator actions stay unavailable until a runtime is attached.';

export function ContainersLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/containers', '/api/cloud/containers');
  const payload = dataOf(state.payload);
  const namespaces = asList(payload.namespaces || payload.containers);
  const catalog = payload.catalog && typeof payload.catalog === 'object' ? (payload.catalog as Record<string, unknown>) : {};
  const plans = asList(catalog.plans);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [planId, setPlanId] = useState('');
  const [workloadName, setWorkloadName] = useState('');
  const [image, setImage] = useState('');
  const [replicas, setReplicas] = useState('1');
  const [port, setPort] = useState('');
  const [workloads, setWorkloads] = useState<Record<string, unknown>[]>([]);

  const filtered = useMemo(
    () => namespaces.filter((row) => matchesQuery(`${text(row.displayName, text(row.name))} ${text(row.namespace)}`, search)),
    [namespaces, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    if (selected) void loadNamespace(text(selected.id));
    if (leaf === 'logs') void loadLogs();
    // Load workloads or the empty orchestrator log list for this leaf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf, selected ? text(selected.id) : '', state.loading]);

  async function loadLogs() {
    const result = await getJson('/api/cloud/containers?action=logs');
    if (!result.ok) {
      state.setError(result.error);
      setLogs([]);
      return;
    }
    setLogs(asList(dataOf(result.json).logs));
  }

  async function loadNamespace(id: string) {
    const result = await getJson(`/api/cloud/containers?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      setWorkloads([]);
      return;
    }
    setWorkloads(asList(dataOf(result.json).workloads));
  }

  async function createNamespace() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/containers', 'POST', {
      action: 'create_namespace',
      displayName: displayName.trim(),
      planId: planId || text(plans[0]?.id),
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function createWorkload() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/containers', 'POST', {
      action: 'create_workload',
      namespaceId: text(selected.id),
      name: workloadName.trim(),
      image: image.trim(),
      requestedReplicas: Number(replicas) || 1,
      containerPort: port.trim() ? Number(port) : undefined,
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await loadNamespace(text(selected.id));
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
      metrics={[{ label: 'Namespaces', value: namespaces.length }]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter namespaces">
        <select
          className={inputClass}
          value={selected ? text(selected.id) : ''}
          onChange={(event) => {
            setSelectedId(event.target.value);
            void loadNamespace(event.target.value);
          }}
        >
          {filtered.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.displayName, text(row.name))}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'workloads' || leaf === 'overview' ? (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-4">
            <Field label="Workload">
              <input className={inputClass} value={workloadName} onChange={(event) => setWorkloadName(event.target.value)} />
            </Field>
            <Field label="Image">
              <input className={inputClass} value={image} onChange={(event) => setImage(event.target.value)} placeholder="registry/app:tag" />
            </Field>
            <Field label="Replicas">
              <input className={inputClass} value={replicas} onChange={(event) => setReplicas(event.target.value)} />
            </Field>
            <Field label="Port">
              <input className={inputClass} value={port} onChange={(event) => setPort(event.target.value)} />
            </Field>
          </div>
          <ConsoleBtn variant="primary" disabled={!selected || state.busy || !workloadName.trim() || !image.trim()} onClick={() => void createWorkload()}>
            Record workload
          </ConsoleBtn>
          <LeafTable
            columns={['Workload', 'Image', 'Replicas', 'Port', 'Runtime']}
            rows={workloads.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.name),
                text(row.image),
                text(row.requestedReplicas, '—'),
                text(row.containerPort, '—'),
                text(row.runtimeStatusLabel, 'inventory'),
              ],
            }))}
            emptyTitle="No workloads in this namespace"
            emptyHint="Record a workload image. Scale, restart, and exec stay unavailable until an orchestrator is attached."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <Unsupported
          title="CPU, memory, and pod counts are not published"
          hint="The containers API stores namespace and workload inventory. Observed replica and usage meters stay unpublished."
        />
      ) : null}

      {leaf === 'logs' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            The containers API returns stored log rows. Empty stays empty until an orchestrator writes them.
          </p>
          <LeafTable
            columns={['When', 'Workload', 'Message']}
            rows={logs.map((row, index) => ({
              id: text(row.id, String(index)),
              cells: [text(row.timestamp, text(row.createdAt)), text(row.workload, text(row.name, '—')), text(row.message, text(row.detail))],
            }))}
            emptyTitle="No container logs"
            emptyHint="GET /api/cloud/containers?action=logs returned no rows. An orchestrator is not attached."
          />
        </div>
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Namespace', 'Plan', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.displayName, text(row.name)), text(row.plan, text(row.planId)), text(row.inventoryStatusLabel, text(row.inventoryStatus))],
            }))}
            emptyTitle="No namespaces"
            emptyHint="Create a namespace to store container inventory."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Display name">
              <input className={inputClass} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </Field>
            <Field label="Plan">
              <select className={inputClass} value={planId} onChange={(event) => setPlanId(event.target.value)}>
                <option value="">Default plan</option>
                {plans.map((plan) => (
                  <option key={text(plan.id)} value={text(plan.id)}>
                    {text(plan.name, text(plan.id))}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !displayName.trim()} onClick={() => void createNamespace()}>
                Create namespace
              </ConsoleBtn>
              {selected ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() =>
                    void sendJson(`/api/cloud/containers?id=${encodeURIComponent(text(selected.id))}`, 'DELETE').then(() => state.load())
                  }
                >
                  Delete namespace
                </ConsoleBtn>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
