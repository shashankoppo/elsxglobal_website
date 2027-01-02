'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, mutationError, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { adapterConnected, asRecord, meterValue } from '@/lib/portal/desks/compute-http';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY = 'Namespace inventory is stored here. Replica, CPU, and log meters appear only when the API returns them.';

export function ContainersLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/containers', '/api/cloud/containers');
  const payload = dataOf(state.payload);
  const namespaces = asList(payload.namespaces || payload.containers);
  const catalog = payload.catalog && typeof payload.catalog === 'object' ? (payload.catalog as Record<string, unknown>) : {};
  const plans = asList(catalog.plans);
  const probe = asRecord(payload.orchestrator || payload.backend);
  const stats = asRecord(payload.stats || payload.meters);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [planId, setPlanId] = useState('');
  const [workloadName, setWorkloadName] = useState('');
  const [image, setImage] = useState('');
  const [replicas, setReplicas] = useState('1');
  const [port, setPort] = useState('');
  const [workloads, setWorkloads] = useState<Record<string, unknown>[]>([]);
  const [logs, setLogs] = useState<Record<string, unknown>[]>([]);
  const [detailMeters, setDetailMeters] = useState<Record<string, unknown>>({});
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });

  const filtered = useMemo(
    () => namespaces.filter((row) => matchesQuery(`${text(row.displayName, text(row.name))} ${text(row.namespace)}`, search)),
    [namespaces, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (selected) void loadNamespace(text(selected.id));
    if (leaf === 'logs') void loadLogs();
    // Load workloads or the orchestrator log list for this leaf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf, selected ? text(selected.id) : '', state.loading]);

  async function loadLogs() {
    const result = await getJson('/api/cloud/containers?action=logs');
    if (!result.ok) {
      state.setError(result.error);
      setLogs([]);
      return;
    }
    const rows = asList(dataOf(result.json).logs);
    setLogs(rows.filter((row) => text(row.message) || text(row.detail)));
  }

  async function loadNamespace(id: string) {
    const result = await getJson(`/api/cloud/containers?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      setWorkloads([]);
      return;
    }
    const next = dataOf(result.json);
    setWorkloads(asList(next.workloads));
    setDetailMeters({
      ...asRecord(next.stats || next.meters),
      ...asRecord(next.namespace),
    });
  }

  async function createNamespace(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/containers',
      'POST',
      withGatewayOptions(
        {
          action: 'create_namespace',
          displayName: displayName.trim(),
          planId: planId || text(plans[0]?.id) || 'starter',
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createNamespace(next))) return;
    if (!result.ok) state.setError(mutationError(result, 'The namespace was not saved.', 'Purchase the Containers plan before creating a namespace.'));
    else state.setNotice('Namespace recorded.');
    await state.load();
  }

  async function createWorkload(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/containers',
      'POST',
      withGatewayOptions(
        {
          action: 'create_workload',
          namespaceId: text(selected.id),
          name: workloadName.trim(),
          image: image.trim(),
          requestedReplicas: replicas.trim() ? Number(replicas) : undefined,
          containerPort: port.trim() ? Number(port) : undefined,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createWorkload(next))) return;
    if (!result.ok) state.setError(mutationError(result, 'The workload was not saved.', 'Purchase the Containers plan before creating a workload.'));
    else state.setNotice('Workload recorded.');
    await loadNamespace(text(selected.id));
  }

  async function deleteNamespace(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    if (!tokens && !window.confirm('Delete this namespace?')) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/containers?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteNamespace(next))) return;
    if (!result.ok) state.setError(mutationError(result, 'The namespace was not deleted.', 'Purchase the Containers plan before deleting a namespace.'));
    else state.setNotice('Namespace record deleted.');
    await state.load();
  }

  const cpu = meterValue(detailMeters.cpuUsed ?? selected?.cpuUsed ?? stats.cpuUsed);
  const mem = meterValue(detailMeters.memUsed ?? selected?.memUsed ?? stats.memUsed);
  const pods = meterValue(detailMeters.pods ?? selected?.pods ?? stats.pods);
  const observed = meterValue(detailMeters.observedReplicas ?? stats.observedReplicas);

  return (
    <>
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
      metrics={[{ label: 'Namespaces', value: namespaces.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={adapterConnected(probe)}
        provider="Container orchestrator"
        detail={text(probe.detail, 'Namespace inventory stays usable when the orchestrator is missing.')}
      />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Pods" value={pods} />
        <HonestMeter label="Observed replicas" value={observed} />
        <HonestMeter label="CPU" value={cpu} />
        <HonestMeter label="Memory" value={mem} />
      </div>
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
            <Field label="Requested replicas">
              <input className={inputClass} value={replicas} onChange={(event) => setReplicas(event.target.value)} />
            </Field>
            <Field label="Port">
              <input className={inputClass} value={port} onChange={(event) => setPort(event.target.value)} />
            </Field>
          </div>
          <ConsoleBtn
            variant="primary"
            disabled={!selected || state.busy || !workloadName.trim() || !image.trim()}
            onClick={() => void createWorkload()}
          >
            Record workload
          </ConsoleBtn>
          <LeafTable
            columns={['Workload', 'Image', 'Requested', 'Observed', 'Port']}
            rows={workloads.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.name),
                text(row.image),
                text(row.requestedReplicas, '—'),
                row.observedReplicas == null ? 'Unavailable' : text(row.observedReplicas),
                text(row.containerPort, '—'),
              ],
            }))}
            emptyTitle="No workloads in this namespace"
            emptyHint="Record a workload image. Observed replicas stay unavailable until the API returns them."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <p className="text-sm text-text-secondary-v4">
          CPU, memory, pod counts, and observed replicas stay Unavailable until the containers API or orchestrator probe returns a number. Requested replica counts are inventory, not live observations.
        </p>
      ) : null}

      {leaf === 'logs' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            The containers API returns stored log rows. Empty stays empty until an orchestrator writes them. This desk does not invent stdout lines.
          </p>
          <LeafTable
            columns={['When', 'Workload', 'Message']}
            rows={logs.map((row, index) => ({
              id: text(row.id, String(index)),
              cells: [text(row.timestamp, text(row.createdAt)), text(row.workload, text(row.name, '—')), text(row.message, text(row.detail))],
            }))}
            emptyTitle="No container logs"
            emptyHint="GET /api/cloud/containers?action=logs returned no rows."
          />
        </div>
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Namespace', 'Plan', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [
                text(row.displayName, text(row.name)),
                text(row.plan, text(row.planId)),
                text(row.inventoryStatusLabel, text(row.inventoryStatus)),
              ],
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
                  onClick={() => void deleteNamespace()}
                >
                  Delete namespace
                </ConsoleBtn>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
    {gateway.modal}
    </>
  );
}
