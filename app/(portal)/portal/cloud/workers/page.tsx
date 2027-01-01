'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Pause, Play, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { publishedBrowserOrigin } from '@/lib/platform/publicSite';
import { ProductConnect } from '@/components/console/ProductConnect';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  DEFAULT_WORKER_SCRIPT,
  sanitizeRoutePattern,
  sanitizeScript,
  sanitizeWorkerName,
} from '@/lib/workers/inventory';
import { adapterConnected, apiError, dataOf, formatWhen, gatewayPending } from '@/lib/portal/desks/compute-http';

const DESK_WORKFLOW_ID = 'workers';

type WorkerRow = {
  id: string;
  name: string;
  route: string;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  script: string;
  scriptBytes: number;
  createdAt: string;
  updatedAt: string;
  requests24h?: number | null;
  latencyMs?: number | null;
  errorRate?: number | null;
};

type WorkerLog = {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number | null;
  message: string;
};

type Backend = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
  title: string;
  detail: string;
};

type PendingMutation =
  | { action: 'create_worker'; name: string; route: string; script: string; intentId: string }
  | { action: 'update_worker'; name: string; route: string; script: string; intentId: string }
  | { action: 'suspend_worker'; id: string; intentId: string }
  | { action: 'resume_worker'; id: string; intentId: string }
  | { action: 'delete_worker'; id: string; intentId: string };

export default function WorkersManagementPage() {
  const [workers, setWorkers] = useState<WorkerRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [logs, setLogs] = useState<WorkerLog[]>([]);
  const [logsDetail, setLogsDetail] = useState('Execution logs are not collected yet.');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backend, setBackend] = useState<Backend>({
    configured: false,
    reachable: false,
    loopback: false,
    title: 'Isolate runtime is not attached',
    detail: '',
  });
  const [meters, setMeters] = useState<{ requests24h: number | null; latencyMs: number | null; errorRate: number | null }>({
    requests24h: null,
    latencyMs: null,
    errorRate: null,
  });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRoute, setNewRoute] = useState('');
  const [newScript, setNewScript] = useState(DEFAULT_WORKER_SCRIPT);
  const [formError, setFormError] = useState('');
  const [editRoute, setEditRoute] = useState('');
  const [editScript, setEditScript] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = workers.find((row) => row.id === selectedId) || null;
  const connected = adapterConnected(backend);

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    try {
      const res = await fetch('/api/cloud/workers', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Workers could not be loaded. Retry on this desk.'));
        return;
      }
      setError('');
      const data = dataOf(json);
      const list = Array.isArray(data.workers) ? (data.workers as WorkerRow[]) : [];
      setWorkers(list);
      const nextBackend = (data.backend || {}) as Backend;
      setBackend({
        configured: Boolean(nextBackend.configured),
        reachable: Boolean(nextBackend.reachable),
        loopback: Boolean(nextBackend.loopback),
        title: nextBackend.title || 'Isolate runtime is not attached',
        detail: nextBackend.detail || '',
      });
      const nextMeters = (data.meters || {}) as Record<string, unknown>;
      setMeters({
        requests24h: typeof nextMeters.requests24h === 'number' ? nextMeters.requests24h : null,
        latencyMs: typeof nextMeters.latencyMs === 'number' ? nextMeters.latencyMs : null,
        errorRate: typeof nextMeters.errorRate === 'number' ? nextMeters.errorRate : null,
      });
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setError('Workers could not be loaded. Check the connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/workers?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Worker detail could not be loaded.'));
        return;
      }
      const data = dataOf(json);
      const worker = data.worker as WorkerRow | undefined;
      if (worker) {
        setWorkers((prev) => prev.map((row) => (row.id === worker.id ? { ...row, ...worker } : row)));
        setEditRoute(worker.route || '');
        setEditScript(worker.script || '');
      }
      setLogs(Array.isArray(data.logs) ? (data.logs as WorkerLog[]) : []);
      setLogsDetail(String((data.logsMeta as { detail?: string } | undefined)?.detail || 'Execution logs are not collected yet.'));
    } catch {
      setError('Worker detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useDeskSync({
    path: '/portal/cloud/workers',
    onRemoteChange: () => {
      void loadDesk(selectedId);
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) {
      setLogs([]);
      setEditRoute('');
      setEditScript('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter((row) =>
      [row.name, row.route, row.inventoryStatusLabel, row.runtimeStatusLabel].some((value) =>
        String(value).toLowerCase().includes(q),
      ),
    );
  }, [workers, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const invokeWorker = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/w/${encodeURIComponent(selected.name)}/`);
      const body = await res.text();
      setNotice(`Invoke ${res.status}: ${body.slice(0, 240) || 'empty body'}`);
      if (selectedId) await loadDetail(selectedId);
    } catch {
      setError('The invoke URL could not be reached.');
    } finally {
      setBusy(false);
    }
  };

  const mutate = async (
    payload: Record<string, unknown>,
    confirmationToken?: string,
    stepUpAuthToken?: string,
    intentId?: string,
  ) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/workers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options:
            confirmationToken || stepUpAuthToken || intentId
              ? { confirmationToken, stepUpAuthToken, intentId }
              : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase an edge compute plan before creating a worker.'));
        return false;
      }
      const pendingGateway = gatewayPending(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway as ActionExecutionResult);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || (json as { success?: boolean }).success === false) {
        setError(apiError(json, 'The worker change was not saved.'));
        return false;
      }
      return dataOf(json);
    } catch {
      setError('The worker change was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createWorker = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    setFormError('');
    const name = sanitizeWorkerName(newName);
    const route = name ? sanitizeRoutePattern(newRoute, name) : null;
    const script = sanitizeScript(newScript);
    if (!name) {
      setFormError('Name must be 2–63 characters of letters, numbers, or hyphen.');
      return;
    }
    if (!route) {
      setFormError('Route must be 240 characters or fewer and cannot contain spaces.');
      return;
    }
    if (script === null) {
      setFormError('Script must be text up to 256 KB.');
      return;
    }
    const result = await mutate({ action: 'create_worker', name, route, script }, confirmationToken, stepUpAuthToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'create_worker', name, route, script, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) {
      setFormError('The worker was not created. Check the name, source, and plan on this account.');
      return;
    }
    const data = result as { worker?: WorkerRow; notice?: string };
    setShowCreate(false);
    setNewName('');
    setNewRoute('');
    setNewScript(DEFAULT_WORKER_SCRIPT);
    setNotice(data.notice || `Worker ${name} saved. Invoke it at /w/${name}/.`);
    await loadDesk(data.worker?.id || selectedId);
  };

  const saveWorker = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    const name = selected.name;
    const route = sanitizeRoutePattern(editRoute, name);
    const script = sanitizeScript(editScript);
    if (!route) {
      setError('Route must be 240 characters or fewer and cannot contain spaces.');
      return;
    }
    if (script === null) {
      setError('Script must be text up to 256 KB.');
      return;
    }
    const result = await mutate({ action: 'update_worker', name, route, script }, confirmationToken, stepUpAuthToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'update_worker', name, route, script, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    const data = result as { notice?: string };
    setNotice(data.notice || 'Source saved. Invoke the worker at /w/' + name + '/.');
    await loadDesk(selected.id);
  };

  const toggleWorker = async (
    action: 'suspend_worker' | 'resume_worker',
    confirmationToken?: string,
    stepUpAuthToken?: string,
    intentId?: string,
  ) => {
    if (!selected) return;
    const result = await mutate({ action, id: selected.id }, confirmationToken, stepUpAuthToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action, id: selected.id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    const data = result as { notice?: string };
    setNotice(data.notice || 'Inventory status saved.');
    await loadDesk(selected.id);
  };

  const deleteWorker = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !stepUpAuthToken && !window.confirm(`Delete worker ${selected.name} from this account?`)) {
      return;
    }
    const result = await mutate({ action: 'delete_worker', id: selected.id }, confirmationToken, stepUpAuthToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_worker', id: selected.id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice(`Deleted ${selected.name}.`);
    setSelectedId(null);
    await loadDesk(null);
  };

  const confirmPending = async (token: string, kind: 'tier1' | 'tier2') => {
    if (!pending) return;
    const intentId = pending.intentId || gatewayResult?.intentId;
    const confirmationToken = kind === 'tier1' ? token : undefined;
    const stepUpAuthToken = kind === 'tier2' ? token : undefined;
    if (pending.action === 'create_worker') {
      setNewName(pending.name);
      setNewRoute(pending.route);
      setNewScript(pending.script);
      await createWorker(confirmationToken, stepUpAuthToken, intentId);
    }
    if (pending.action === 'update_worker') await saveWorker(confirmationToken, stepUpAuthToken, intentId);
    if (pending.action === 'suspend_worker' || pending.action === 'resume_worker') {
      await toggleWorker(pending.action, confirmationToken, stepUpAuthToken, intentId);
    }
    if (pending.action === 'delete_worker') await deleteWorker(confirmationToken, stepUpAuthToken, intentId);
    setPending(null);
    setGatewayOpen(false);
  };

  const recorded = workers.filter((row) => row.inventoryStatus !== 'suspended').length;
  const suspended = workers.filter((row) => row.inventoryStatus === 'suspended').length;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Workers"
        description="Save a worker script, then invoke /w/<name>/ on this deployment. Suspended workers do not answer."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Workers' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk(selectedId)} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn
              variant="primary"
              onClick={() => {
                setFormError('');
                setShowCreate(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Create worker
            </ConsoleBtn>
          </>
        }
      />

      <ProviderStatusBanner
        connected={connected}
        provider="Workerd adapter"
        detail={
          backend.detail ||
          'Scripts still invoke at /w/<name>/ on this deployment even when the isolate adapter is missing.'
        }
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
        <HonestMeter label="Workers" value={workers.length} />
        <HonestMeter label="Recorded" value={recorded} />
        <HonestMeter label="Suspended" value={suspended} />
        <HonestMeter label="Requests 24h" value={meters.requests24h} />
        <HonestMeter label="Latency" value={meters.latencyMs} />
        <HonestMeter label="Error rate" value={meters.errorRate} />
      </div>

      <ProductConnect product="workers" resource={selected?.name} />

      {error ? (
        <div className="space-y-2 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          <p>{error}</p>
          <p className="text-text-muted-v4">The Workers desk stayed on this page. Retry the list request or switch tabs.</p>
          <ConsoleBtn onClick={() => void loadDesk(selectedId)}>Retry</ConsoleBtn>
        </div>
      ) : null}
      {notice ? (
        <div className="rounded border border-signal/30 bg-signal/10 px-3 py-2 text-xs text-text-primary-v4">{notice}</div>
      ) : null}

      {loading && workers.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-10 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading workers
        </div>
      ) : null}
      {loading && workers.length > 0 ? (
        <p className="text-xs text-text-muted-v4" role="status">Refreshing Workers…</p>
      ) : null}
      {!(loading && workers.length === 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-3">
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search workers or routes" />
            {filtered.length === 0 ? (
              <ConsoleEmpty
                title={workers.length === 0 ? 'No workers on this account' : 'No matching workers'}
                hint="Create a worker to store a name, route, and source. Invoke happens at /w/<name>/ on this deployment."
                action={
                  workers.length === 0 ? (
                    <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                      Create worker
                    </ConsoleBtn>
                  ) : null
                }
              />
            ) : (
              <div className="overflow-hidden rounded border border-hairline">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-hairline text-xs text-text-muted-v4">
                    <tr>
                      <th className="px-3 py-2 font-medium">Name</th>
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
                          <p className="font-mono text-xs text-text-primary-v4">{row.name}</p>
                          <p className="text-[11px] text-text-muted-v4 truncate">{row.route || `/w/${row.name}/`}</p>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-text-secondary-v4">
                          {row.inventoryStatusLabel}
                          <span className="block text-text-muted-v4">{row.runtimeStatusLabel}</span>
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
              <ConsoleEmpty title="Select a worker" hint="Choose a worker to inspect source, invoke, and stored logs." />
            ) : (
              <>
                <div className="rounded border border-hairline bg-ink-surface p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                      <p className="text-[11px] text-text-muted-v4 mt-1">
                        {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                        {selected.updatedAt ? ` · updated ${formatWhen(selected.updatedAt)}` : ''}
                      </p>
                      <p className="text-[11px] text-text-secondary-v4 mt-1">
                        Requests 24h {selected.requests24h == null ? 'Unavailable' : selected.requests24h}
                        {' · '}Latency {selected.latencyMs == null ? 'Unavailable' : `${selected.latencyMs} ms`}
                        {' · '}Error rate {selected.errorRate == null ? 'Unavailable' : selected.errorRate}
                      </p>
                      <p className="text-[11px] text-text-secondary-v4 mt-1">
                        {selected.scriptBytes} bytes stored. Invoke{' '}
                        <Link className="text-signal" href={`/w/${selected.name}/`} target="_blank">
                          /w/{selected.name}/
                        </Link>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ConsoleBtn onClick={() => void copyText('invoke', `${publishedBrowserOrigin(window.location.origin)}/w/${selected.name}/`)}>
                        <Copy className="h-3.5 w-3.5" /> {copied === 'invoke' ? 'Copied URL' : 'Copy invoke URL'}
                      </ConsoleBtn>
                      <ConsoleBtn onClick={() => void invokeWorker()} disabled={busy || selected.inventoryStatus === 'suspended'}>
                        Invoke
                      </ConsoleBtn>
                      {selected.inventoryStatus === 'suspended' ? (
                        <ConsoleBtn onClick={() => void toggleWorker('resume_worker')} disabled={busy}>
                          <Play className="h-3.5 w-3.5" /> Resume
                        </ConsoleBtn>
                      ) : (
                        <ConsoleBtn onClick={() => void toggleWorker('suspend_worker')} disabled={busy}>
                          <Pause className="h-3.5 w-3.5" /> Suspend
                        </ConsoleBtn>
                      )}
                      <ConsoleBtn variant="danger" onClick={() => void deleteWorker()} disabled={busy}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </ConsoleBtn>
                    </div>
                  </div>

                  {detailLoading ? (
                    <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-4">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading source
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <label className="block text-xs text-text-primary-v4">
                        Route
                        <input
                          value={editRoute}
                          onChange={(e) => setEditRoute(e.target.value)}
                          className="mt-1 w-full rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <label className="block text-xs text-text-primary-v4">
                        Source
                        <textarea
                          value={editScript}
                          onChange={(e) => setEditScript(e.target.value)}
                          className="mt-1 w-full h-48 rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <ConsoleBtn variant="primary" onClick={() => void saveWorker()} disabled={busy}>
                        <Save className="h-3.5 w-3.5" /> Save source
                      </ConsoleBtn>
                    </div>
                  )}
                </div>

                <div className="rounded border border-hairline bg-ink-surface p-4 space-y-2">
                  <p className="text-xs font-semibold text-text-primary-v4">Stored logs</p>
                  <p className="text-[11px] text-text-muted-v4">{logsDetail}</p>
                  {logs.length === 0 ? (
                    <ConsoleEmpty title="No stored logs" hint="Empty stays empty until an invocation writes a log row." />
                  ) : (
                    <div className="space-y-1 font-mono text-[11px] text-text-secondary-v4">
                      {logs.map((log) => (
                        <p key={log.id}>
                          {formatWhen(log.timestamp)} {log.method} {log.path} {log.statusCode ?? '—'} {log.message}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-text-muted-v4">
        Help:{' '}
        <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>
          {CONTACT.email.support}
        </a>
      </p>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary-v4">Create worker</h3>
            <p className="text-[11px] text-text-secondary-v4">Saves name, route, and source. Invoke at /w/&lt;name&gt;/.</p>
            <label className="block text-xs text-text-primary-v4">
              Name
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="auth-router"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Route
              <input
                value={newRoute}
                onChange={(e) => setNewRoute(e.target.value)}
                className="mt-1 w-full rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="/w/auth-router/"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Source
              <textarea
                value={newScript}
                onChange={(e) => setNewScript(e.target.value)}
                className="mt-1 w-full h-32 rounded border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
              />
            </label>
            {formError ? <p className="text-[11px] text-red-300">{formError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setShowCreate(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" onClick={() => void createWorker()} disabled={busy}>
                Create
              </ConsoleBtn>
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmationModal
        isOpen={gatewayOpen}
        result={gatewayResult}
        onClose={() => {
          setGatewayOpen(false);
          setPending(null);
        }}
        onConfirmTier1={(token) => confirmPending(token, 'tier1')}
        onVerifyTier2={(token) => confirmPending(token, 'tier2')}
      />
    </div>
  );
}
