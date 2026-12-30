'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  sanitizeContainerPort,
  sanitizeDisplayName,
  sanitizeImageRef,
  sanitizeNamespaceName,
  sanitizeRequestedReplicas,
  sanitizeWorkloadName,
} from '@/lib/containers/inventory';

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

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; checkout?: string };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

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
  const [logsDetail, setLogsDetail] = useState('Container logs are not collected on this control plane.');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('Namespace inventory');
  const [backendDetail, setBackendDetail] = useState('');
  const [honesty, setHonesty] = useState('');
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

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/containers');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNamespaces([]);
        setSelectedId(null);
        setWorkloads([]);
        setError(apiError(json, 'Namespaces could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.namespaces) ? data.namespaces : [];
      setNamespaces(list);
      setBackendTitle(data.backend?.title || 'Namespace inventory');
      setBackendDetail(data.backend?.detail || '');
      setHonesty(data.honesty || '');
      setPlans(Array.isArray(data.catalog?.plans) ? data.catalog.plans : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: NamespaceItem) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setNamespaces([]);
      setSelectedId(null);
      setWorkloads([]);
      setError('Namespaces could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/containers?id=${encodeURIComponent(id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkloads([]);
        setError(apiError(json, 'Namespace detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.namespace) {
        setNamespaces((prev) => prev.map((row) => (row.id === data.namespace.id ? data.namespace : row)));
      }
      setWorkloads(Array.isArray(data.workloads) ? data.workloads : []);
      setWorkloadsTitle(data.workloadsStatus?.title || 'No workloads recorded');
      setWorkloadsDetail(data.workloadsStatus?.detail || '');
      setLogsDetail(data.logsStatus?.detail || 'Container logs are not collected on this control plane.');
    } catch {
      setWorkloads([]);
      setError('Namespace detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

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
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The namespace request was not completed.'));
        return false;
      }
      return json.data || json;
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
    setNotice(`Namespace ${payload.namespace} was recorded. No cluster is attached.`);
    await loadDesk((result as { namespace?: NamespaceItem }).namespace?.id);
  };

  const deleteNamespace = async (id: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_namespace', id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_namespace', id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Namespace record deleted. No cluster was attached.');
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
    setNotice(`Workload ${payload.name} was recorded. No pod was scheduled.`);
    await loadDetail(payload.namespaceId);
  };

  const deleteWorkload = async (workloadId: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_workload', workloadId }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_workload', workloadId, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Workload record deleted. No cluster was attached.');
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
      setNotice(apiError(json, 'A container orchestrator is not attached. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Containers"
        description="Record namespace and workload names for this account. Containers stay inventory until a runtime is attached. Replica counts, logs, CPU, and memory stay unpublished."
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
              <Plus className="h-3.5 w-3.5" /> Record namespace
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="containers" resource={selected?.namespace || selected?.displayName} />

      <ConsoleStatStrip
        items={[
          { label: 'Namespaces', value: namespaces.length },
          { label: 'Pods', value: 'Unavailable' },
          { label: 'Replicas', value: 'Unavailable' },
          { label: 'CPU / memory', value: 'Unmetered' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backendDetail || 'Loading inventory status…'}
        </p>
        {honesty ? <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{honesty}</p> : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter namespaces" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading namespaces
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={namespaces.length === 0 ? 'No namespaces on this account' : 'No namespaces match this filter'}
              hint="Record a namespace name after a containers plan is on the account. Workloads stay unscheduled until an orchestrator is attached."
              action={
                namespaces.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Record namespace
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === row.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <p className="text-sm font-semibold truncate text-text-primary-v4">{row.displayName}</p>
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-0.5">{row.namespace}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-0.5">
                    {row.inventoryStatusLabel} · {row.runtimeStatusLabel}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a namespace" hint="Choose a recorded namespace to review inventory fields and workload rows." />
          ) : (
            <>
              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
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
                        if (window.confirm(`Delete inventory record ${selected.namespace}?`)) {
                          void deleteNamespace(selected.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete record
                    </ConsoleBtn>
                  </div>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-text-muted-v4">Plan label</dt>
                    <dd className="font-mono text-text-primary-v4">{selected.plan}</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Cluster</dt>
                    <dd className="text-text-secondary-v4">Not published</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Observed pods</dt>
                    <dd className="text-text-secondary-v4">Unavailable</dd>
                  </div>
                  <div>
                    <dt className="text-text-muted-v4">Created</dt>
                    <dd className="font-mono text-text-primary-v4">
                      {selected.createdAt ? new Date(selected.createdAt).toLocaleString('en-IN') : 'Not recorded'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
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
                    hint="Empty means this desk has no stored rows for the namespace. It is not a live replica count of zero."
                  />
                ) : (
                  <ul className="space-y-2">
                    {workloads.map((row) => (
                      <li key={row.id} className="rounded-lg border border-hairline bg-ink px-3 py-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold font-mono text-text-primary-v4">{row.name}</p>
                            <p className="text-[11px] text-text-muted-v4 mt-1 break-all">{row.image || 'Image not recorded'}</p>
                            <p className="text-[11px] text-text-secondary-v4 mt-1">
                              Requested replicas: {row.requestedReplicas ?? 'Not recorded'} · Observed: unavailable
                            </p>
                            <p className="text-[11px] text-text-muted-v4 mt-0.5">{row.runtimeStatusLabel}</p>
                          </div>
                          <ConsoleBtn
                            variant="danger"
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Delete workload record ${row.name}?`)) {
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
                <p className="text-[11px] text-text-muted-v4 leading-relaxed">{logsDetail}</p>
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn onClick={() => void runtimeNotice('scale')} disabled={busy}>
                    Scale unavailable
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void runtimeNotice('logs')} disabled={busy}>
                    Logs unavailable
                  </ConsoleBtn>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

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
            <h3 className="text-sm font-semibold text-text-primary-v4">Record a namespace</h3>
            <p className="text-[11px] text-text-muted-v4">
              This stores a namespace name on the account. It does not start a cluster or schedule pods.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Display name
              <input
                value={newDisplayName}
                onChange={(event) => setNewDisplayName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Analytics backend"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Plan label
              <select
                value={newPlan}
                onChange={(event) => setNewPlan(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
              </select>
            </label>
            {plans.length > 0 ? (
              <p className="text-[11px] text-text-muted-v4">
                Catalog:{' '}
                {plans.map((plan) => `${plan.name} ${formatInr(plan.monthlyPaise)}/mo`).join(' · ')}
              </p>
            ) : null}
            <p className="text-[11px] text-text-muted-v4">
              Need a plan first?{' '}
              <Link href="/vaulthost/pricing?category=containers" className="text-signal">
                View container plans
              </Link>
              . Support: {CONTACT.email.support}.
            </p>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Recording…' : 'Record'}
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
            <p className="text-[11px] text-text-muted-v4">
              This stores a name and image ref. It does not pull the image or start a replica.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={workloadName}
                onChange={(event) => setWorkloadName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="web-api"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Image ref
              <input
                value={workloadImage}
                onChange={(event) => setWorkloadImage(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="ghcr.io/acme/api:1.2.3"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Requested replicas (inventory only)
              <input
                value={workloadReplicas}
                onChange={(event) => setWorkloadReplicas(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="1"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Container port (optional)
              <input
                value={workloadPort}
                onChange={(event) => setWorkloadPort(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="8080"
              />
            </label>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowWorkload(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Recording…' : 'Record'}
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
