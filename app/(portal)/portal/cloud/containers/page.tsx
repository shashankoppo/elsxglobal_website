'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  sanitizeContainerPort,
  sanitizeDisplayName,
  sanitizeImageRef,
  sanitizeNamespaceName,
  sanitizeRequestedReplicas,
  sanitizeWorkloadName,
} from '@/lib/containers/inventory';
import { adapterConnected, apiError, dataOf, formatWhen, gatewayPending, meterValue } from '@/lib/portal/desks/compute-http';

const DESK_WORKFLOW_ID = 'containers';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
};

type NamespaceItem = {
  id: string;
  displayName: string;
  namespace: string;
  plan: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  createdAt: string;
  cpuUsed?: number | null;
  memUsed?: number | null;
  pods?: number | null;
};

type WorkloadItem = {
  id: string;
  name: string;
  image: string;
  requestedReplicas: number | null;
  containerPort: number | null;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  createdAt: string;
  observedReplicas?: number | null;
  availableReplicas?: number | null;
};

type PendingMutation =
  | { action: 'create_namespace'; displayName: string; namespace: string; plan: string; intentId: string }
  | { action: 'delete_namespace'; id: string; intentId: string }
  | {
      action: 'create_workload';
      namespaceId: string;
      name: string;
      image: string;
      requestedReplicas?: number;
      containerPort?: number;
      intentId: string;
    }
  | { action: 'delete_workload'; workloadId: string; intentId: string };

const LEAVES = [
  { id: 'overview', href: '/portal/cloud/containers', label: 'Overview' },
  { id: 'workloads', href: '/portal/cloud/containers/workloads', label: 'Workloads' },
  { id: 'metrics', href: '/portal/cloud/containers/metrics', label: 'Metrics' },
  { id: 'logs', href: '/portal/cloud/containers/logs', label: 'Logs' },
  { id: 'settings', href: '/portal/cloud/containers/settings', label: 'Settings' },
];

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

export default function ContainersManagementPage() {
  const [namespaces, setNamespaces] = useState<NamespaceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [workloads, setWorkloads] = useState<WorkloadItem[]>([]);
  const [workloadsTitle, setWorkloadsTitle] = useState('No workloads recorded');
  const [workloadsDetail, setWorkloadsDetail] = useState('');
  const [logs, setLogs] = useState<Array<{ id: string; timestamp: string; workload: string; message: string }>>([]);
  const [logsDetail, setLogsDetail] = useState('Container logs are not collected on this control plane.');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backend, setBackend] = useState({ configured: false, reachable: false, title: 'Namespace inventory', detail: '' });
  const [honesty, setHonesty] = useState('');
  const [meters, setMeters] = useState<{
    cpuUsed: string | number | null;
    memUsed: string | number | null;
    pods: string | number | null;
    observedReplicas: string | number | null;
  }>({ cpuUsed: null, memUsed: null, pods: null, observedReplicas: null });
  const [plans, setPlans] = useState<CatalogPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showWorkload, setShowWorkload] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPlan, setNewPlan] = useState('starter');
  const [workloadName, setWorkloadName] = useState('');
  const [workloadImage, setWorkloadImage] = useState('');
  const [workloadReplicas, setWorkloadReplicas] = useState('');
  const [workloadPort, setWorkloadPort] = useState('');
  const [formError, setFormError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = namespaces.find((row) => row.id === selectedId) || null;
  const connected = adapterConnected(backend);

  const applyMeters = (payload: Record<string, unknown>, namespace?: NamespaceItem | null) => {
    const stats = (payload.stats || payload.meters || {}) as Record<string, unknown>;
    setMeters({
      cpuUsed: meterValue(namespace?.cpuUsed ?? stats.cpuUsed),
      memUsed: meterValue(namespace?.memUsed ?? stats.memUsed),
      pods: meterValue(namespace?.pods ?? stats.pods),
      observedReplicas: meterValue(stats.observedReplicas),
    });
  };

  const loadLogs = useCallback(async () => {
    const res = await fetch('/api/cloud/containers?action=logs', { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLogs([]);
      setLogsDetail(apiError(json, 'Container logs are not collected on this control plane.'));
      return;
    }
    const data = dataOf(json);
    const rows = Array.isArray(data.logs) ? data.logs : [];
    setLogs(
      rows
        .filter((row) => row && typeof row === 'object')
        .map((row, index) => {
          const item = row as Record<string, unknown>;
          return {
            id: String(item.id || index),
            timestamp: String(item.timestamp || item.createdAt || ''),
            workload: String(item.workload || item.name || '—'),
            message: String(item.message || item.detail || ''),
          };
        })
        .filter((row) => row.message),
    );
    setLogsDetail(String((data.logsStatus as { detail?: string } | undefined)?.detail || 'Container logs are not collected.'));
  }, []);

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/containers', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNamespaces([]);
        setSelectedId(null);
        setWorkloads([]);
        setError(apiError(json, 'Namespaces could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      const list = Array.isArray(data.namespaces) ? (data.namespaces as NamespaceItem[]) : [];
      setNamespaces(list);
      const probe = (data.orchestrator || data.backend || {}) as Record<string, unknown>;
      setBackend({
        configured: Boolean(probe.configured),
        reachable: Boolean(probe.reachable),
        title: String((data.backend as { title?: string } | undefined)?.title || probe.title || 'Namespace inventory'),
        detail: String((data.backend as { detail?: string } | undefined)?.detail || probe.detail || ''),
      });
      setHonesty(typeof data.honesty === 'string' ? data.honesty : '');
      applyMeters(data);
      const catalog = data.catalog && typeof data.catalog === 'object' ? (data.catalog as { plans?: CatalogPlan[] }) : {};
      setPlans(Array.isArray(catalog.plans) ? catalog.plans : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
      await loadLogs();
    } catch {
      setNamespaces([]);
      setSelectedId(null);
      setWorkloads([]);
      setError('Namespaces could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [loadLogs]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/containers?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkloads([]);
        setError(apiError(json, 'Namespace detail could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      const namespace = data.namespace as NamespaceItem | undefined;
      if (namespace) {
        setNamespaces((prev) => prev.map((row) => (row.id === namespace.id ? namespace : row)));
        applyMeters(data, namespace);
      }
      setWorkloads(Array.isArray(data.workloads) ? (data.workloads as WorkloadItem[]) : []);
      const status = data.workloadsStatus as { title?: string; detail?: string } | undefined;
      setWorkloadsTitle(status?.title || 'No workloads recorded');
      setWorkloadsDetail(status?.detail || '');
      setLogsDetail(String((data.logsStatus as { detail?: string } | undefined)?.detail || logsDetail));
    } catch {
      setWorkloads([]);
      setError('Namespace detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [logsDetail]);

  useDeskSync({
    path: '/portal/cloud/containers',
    onRemoteChange: () => {
      void loadDesk(selectedId);
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) {
      setWorkloads([]);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return namespaces;
    return namespaces.filter((row) =>
      [row.displayName, row.namespace, row.inventoryStatusLabel, row.runtimeStatusLabel]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [namespaces, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/containers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a containers plan before recording a namespace.'));
        return false;
      }
      const pendingGateway = gatewayPending(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway as ActionExecutionResult);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || (json as { success?: boolean }).success === false) {
        setError(apiError(json, 'The namespace request was not completed.'));
        return false;
      }
      return dataOf(json);
    } catch {
      setError('The namespace request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createNamespace = async (
    payload: { displayName: string; namespace: string; plan: string },
    confirmationToken?: string,
    intentId?: string,
  ) => {
    const result = await mutate({ action: 'create_namespace', ...payload }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'create_namespace', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowCreate(false);
    setNewDisplayName('');
    setFormError('');
    setNotice(`Namespace ${payload.namespace} recorded.`);
    await loadDesk((result as { namespace?: NamespaceItem }).namespace?.id);
  };

  const deleteNamespace = async (id: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_namespace', id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_namespace', id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Namespace record deleted.');
    await loadDesk(null);
  };

  const createWorkload = async (
    payload: {
      namespaceId: string;
      name: string;
      image: string;
      requestedReplicas?: number;
      containerPort?: number;
    },
    confirmationToken?: string,
    intentId?: string,
  ) => {
    const result = await mutate({ action: 'create_workload', ...payload }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'create_workload', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowWorkload(false);
    setWorkloadName('');
    setWorkloadImage('');
    setWorkloadReplicas('');
    setWorkloadPort('');
    setFormError('');
    setNotice(`Workload ${payload.name} recorded.`);
    await loadDetail(payload.namespaceId);
  };

  const deleteWorkload = async (workloadId: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_workload', workloadId }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_workload', workloadId, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Workload record deleted.');
    if (selectedId) await loadDetail(selectedId);
  };

  const runtimeNotice = async (action: 'scale' | 'logs') => {
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/containers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, namespaceId: selected?.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(apiError(json, 'The orchestrator did not run that action.'));
        return;
      }
      setNotice(action === 'logs' ? 'Log request completed.' : 'Scale request completed.');
      await loadLogs();
    } finally {
      setBusy(false);
    }
  };

  const observedFromWorkloads = workloads
    .map((row) => row.observedReplicas)
    .filter((value): value is number => typeof value === 'number');
  const observedReplicaMeter =
    meters.observedReplicas ?? (observedFromWorkloads.length ? observedFromWorkloads.reduce((sum, n) => sum + n, 0) : null);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Containers"
        description="Record namespace and workload names. Replica, CPU, and log meters appear only when the orchestrator returns them."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Containers' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
              <Plus className="h-3.5 w-3.5" /> Create namespace
            </ConsoleBtn>
          </>
        }
      />

      <ConsoleTabs items={LEAVES.map((item) => ({ href: item.href, label: item.label, active: item.id === 'overview' }))} />

      <ProviderStatusBanner
        connected={connected}
        provider="Container orchestrator"
        detail={backend.detail || honesty || 'Namespace inventory stays usable when the orchestrator is missing.'}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <HonestMeter label="Namespaces" value={namespaces.length} />
        <HonestMeter label="Pods" value={meters.pods} />
        <HonestMeter label="Observed replicas" value={observedReplicaMeter} />
        <HonestMeter label="CPU" value={meters.cpuUsed} />
        <HonestMeter label="Memory" value={meters.memUsed} />
      </div>

      <ProductConnect product="containers" resource={selected?.namespace || selected?.displayName} />

      {error ? (
        <div className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter namespaces" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading namespaces
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={namespaces.length === 0 ? 'No namespaces on this account' : 'No namespaces match this filter'}
              hint="Create a namespace after a containers plan is on the account."
              action={
                namespaces.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Create namespace
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="overflow-hidden rounded border border-hairline">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-hairline text-xs text-text-muted-v4">
                  <tr>
                    <th className="px-3 py-2 font-medium">Namespace</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-b border-hairline last:border-0 cursor-pointer ${
                        selectedId === row.id ? 'bg-signal/5' : ''
                      }`}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <td className="px-3 py-2">
                        <p className="text-xs font-semibold text-text-primary-v4">{row.displayName}</p>
                        <p className="font-mono text-[11px] text-text-muted-v4">{row.namespace}</p>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-text-muted-v4">
                        {row.inventoryStatusLabel}
                        <span className="block">{row.runtimeStatusLabel}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a namespace" hint="Choose a namespace to review workloads and orchestrator meters." />
          ) : (
            <>
              <div className="rounded border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-text-primary-v4">{selected.displayName}</h2>
                    <p className="text-[11px] font-mono text-text-muted-v4 mt-1">{selected.namespace}</p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">
                      {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                    </ConsoleBtn>
                    <ConsoleBtn
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete namespace ${selected.namespace}?`)) {
                          void deleteNamespace(selected.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </ConsoleBtn>
                  </div>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-text-muted-v4">Plan label</dt>
                    <dd className="font-mono text-text-primary-v4">{selected.plan}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Created</dt>
                    <dd className="font-mono text-text-primary-v4">{formatWhen(selected.createdAt)}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-text-primary-v4">{workloadsTitle}</h3>
                  <ConsoleBtn variant="primary" onClick={() => setShowWorkload(true)} disabled={busy}>
                    <Plus className="h-3.5 w-3.5" /> Record workload
                  </ConsoleBtn>
                </div>
                <p className="text-[11px] text-text-secondary-v4 leading-relaxed">
                  {workloadsDetail || 'Workloads are listed only when stored rows exist for this namespace.'}
                </p>
                {detailLoading ? (
                  <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-4">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading namespace detail
                  </div>
                ) : workloads.length === 0 ? (
                  <ConsoleEmpty
                    title="No workloads to show"
                    hint="Empty means this namespace has no stored workload rows."
                  />
                ) : (
                  <ul className="space-y-2">
                    {workloads.map((row) => (
                      <li key={row.id} className="rounded border border-hairline bg-ink px-3 py-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold font-mono text-text-primary-v4">{row.name}</p>
                            <p className="text-[11px] text-text-muted-v4 mt-1 break-all">{row.image || 'Image not recorded'}</p>
                            <p className="text-[11px] text-text-secondary-v4 mt-1">
                              Requested replicas: {row.requestedReplicas ?? 'Not recorded'} · Observed:{' '}
                              {row.observedReplicas == null ? 'Unavailable' : row.observedReplicas}
                            </p>
                            <p className="text-[11px] text-text-muted-v4 mt-0.5">{row.runtimeStatusLabel}</p>
                          </div>
                          <ConsoleBtn
                            variant="danger"
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Delete workload ${row.name}?`)) {
                                void deleteWorkload(row.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </ConsoleBtn>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn onClick={() => void runtimeNotice('scale')} disabled={busy}>
                    Scale
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void runtimeNotice('logs')} disabled={busy}>
                    Fetch logs
                  </ConsoleBtn>
                </div>
              </div>

              <div className="rounded border border-hairline bg-ink-surface p-4 space-y-2">
                <p className="text-xs font-semibold text-text-primary-v4">Logs</p>
                <p className="text-[11px] text-text-muted-v4">{logsDetail}</p>
                {logs.length === 0 ? (
                  <ConsoleEmpty title="No container logs" hint="Empty stays empty until the orchestrator returns log rows." />
                ) : (
                  <div className="space-y-1 font-mono text-[11px] text-text-secondary-v4">
                    {logs.map((row) => (
                      <p key={row.id}>
                        {formatWhen(row.timestamp)} {row.workload} {row.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <p className="text-[11px] text-text-muted-v4">
        Need a plan first?{' '}
        <Link href="/vaulthost/pricing?category=containers" className="text-signal">
          View container plans
        </Link>
        . Support: {CONTACT.email.support}.
      </p>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const displayName = sanitizeDisplayName(newDisplayName);
              if (!displayName) {
                setFormError('Display name must be 2–80 characters.');
                return;
              }
              const namespace = sanitizeNamespaceName(displayName);
              if (!namespace) {
                setFormError('Namespace name must be 2–63 characters of letters, numbers, or hyphens.');
                return;
              }
              void createNamespace({ displayName, namespace, plan: newPlan });
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Create a namespace</h3>
            <p className="text-[11px] text-text-muted-v4">Stores a namespace name on this account.</p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Display name
              <input
                value={newDisplayName}
                onChange={(event) => setNewDisplayName(event.target.value)}
                required
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Analytics backend"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Plan label
              <select
                value={newPlan}
                onChange={(event) => setNewPlan(event.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
              </select>
            </label>
            {plans.length > 0 ? (
              <p className="text-[11px] text-text-muted-v4">
                Catalog: {plans.map((plan) => `${plan.name} ${formatInr(plan.monthlyPaise)}/mo`).join(' · ')}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Create'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {showWorkload && selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const name = sanitizeWorkloadName(workloadName);
              if (!name) {
                setFormError('Workload name must be 2–63 characters of letters, numbers, or hyphens.');
                return;
              }
              const image = sanitizeImageRef(workloadImage);
              if (!image) {
                setFormError('Image ref must be a registry path without spaces.');
                return;
              }
              const requestedReplicas = sanitizeRequestedReplicas(workloadReplicas);
              if (requestedReplicas === null) {
                setFormError('Requested replicas must be a whole number between 1 and 20.');
                return;
              }
              const containerPort = sanitizeContainerPort(workloadPort);
              if (containerPort === null) {
                setFormError('Container port must be a whole number between 1 and 65535.');
                return;
              }
              void createWorkload({
                namespaceId: selected.id,
                name,
                image,
                requestedReplicas,
                containerPort,
              });
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Record a workload</h3>
            <p className="text-[11px] text-text-muted-v4">Stores a name and image ref. Observed replicas stay unpublished until the API returns them.</p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={workloadName}
                onChange={(event) => setWorkloadName(event.target.value)}
                required
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="web-api"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Image ref
              <input
                value={workloadImage}
                onChange={(event) => setWorkloadImage(event.target.value)}
                required
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="ghcr.io/acme/api:1.2.3"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Requested replicas
              <input
                value={workloadReplicas}
                onChange={(event) => setWorkloadReplicas(event.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="1"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Container port (optional)
              <input
                value={workloadPort}
                onChange={(event) => setWorkloadPort(event.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="8080"
              />
            </label>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowWorkload(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Record'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {gatewayOpen && gatewayResult ? (
        <ActionConfirmationModal
          isOpen={gatewayOpen}
          result={gatewayResult}
          onClose={() => setGatewayOpen(false)}
          onConfirmTier1={async (token) => {
            if (pending?.action === 'create_namespace') {
              await createNamespace(pending, token, pending.intentId);
            }
            if (pending?.action === 'delete_namespace') {
              await deleteNamespace(pending.id, token, pending.intentId);
            }
            if (pending?.action === 'create_workload') {
              await createWorkload(pending, token, pending.intentId);
            }
            if (pending?.action === 'delete_workload') {
              await deleteWorkload(pending.workloadId, token, pending.intentId);
            }
            setGatewayOpen(false);
          }}
          onVerifyTier2={async () => undefined}
        />
      ) : null}
    </div>
  );
}
