'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Pause, Play, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  DEFAULT_WORKER_SCRIPT,
  sanitizeRoutePattern,
  sanitizeScript,
  sanitizeWorkerName,
} from '@/lib/workers/inventory';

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
  fleet: boolean;
  title: string;
  detail: string;
};

type PendingMutation =
  | { action: 'create_worker'; name: string; route: string; script: string; intentId: string }
  | { action: 'update_worker'; name: string; route: string; script: string; intentId: string }
  | { action: 'suspend_worker'; id: string; intentId: string }
  | { action: 'resume_worker'; id: string; intentId: string }
  | { action: 'delete_worker'; id: string; intentId: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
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
    fleet: false,
    title: 'Isolate runtime is not attached',
    detail: '',
  });
  const [meterDetail, setMeterDetail] = useState('Request volume is not metered on this desk.');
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

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/workers');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkers([]);
        setSelectedId(null);
        setError(apiError(json, 'Workers could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.workers) ? data.workers : [];
      setWorkers(list);
      setBackend({
        configured: Boolean(data.backend?.configured),
        reachable: Boolean(data.backend?.reachable),
        loopback: Boolean(data.backend?.loopback),
        fleet: false,
        title: data.backend?.title || 'Isolate runtime is not attached',
        detail: data.backend?.detail || '',
      });
      setMeterDetail(data.meters?.detail || 'Request volume is not metered on this desk.');
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: WorkerRow) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setWorkers([]);
      setSelectedId(null);
      setError('Workers could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/workers?id=${encodeURIComponent(id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Worker detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.worker) {
        setWorkers((prev) => prev.map((row) => (row.id === data.worker.id ? { ...row, ...data.worker } : row)));
        setEditRoute(data.worker.route || '');
        setEditScript(data.worker.script || '');
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setLogsDetail(data.logsMeta?.detail || 'Execution logs are not collected yet.');
      if (data.backend) {
        setBackend({
          configured: Boolean(data.backend.configured),
          reachable: Boolean(data.backend.reachable),
          loopback: Boolean(data.backend.loopback),
          fleet: false,
          title: data.backend.title || 'Isolate runtime is not attached',
          detail: data.backend.detail || '',
        });
      }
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
      const text = await res.text();
      setNotice(`Invoke ${res.status}: ${text.slice(0, 240) || 'empty body'}`);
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
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The worker change was not saved.'));
        return false;
      }
      return json.data || json;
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
    const result = await mutate(
      { action: 'create_worker', name, route, script },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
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
    setNotice(data.notice || `Worker ${name} saved to inventory. Runtime execution is not confirmed.`);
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
    const result = await mutate(
      { action: 'update_worker', name, route, script },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'update_worker', name, route, script, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    const data = result as { notice?: string };
    setNotice(data.notice || 'Source saved to inventory. This is not a finished global rollout.');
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
    setNotice(data.notice || 'Inventory status saved. Runtime is still not confirmed.');
    await loadDesk(selected.id);
  };

  const deleteWorker = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !stepUpAuthToken && !window.confirm(`Delete worker ${selected.name} from this account inventory?`)) {
      return;
    }
    const result = await mutate({ action: 'delete_worker', id: selected.id }, confirmationToken, stepUpAuthToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_worker', id: selected.id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice(`Deleted ${selected.name} from inventory.`);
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
    <div className="space-y-5">
      <ConsolePageHeader
        title="Workers"
        description="Save a worker script, then open /w/<name>/ to run it on this deployment. Isolate fleets are not attached. Suspended workers do not answer."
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

      <ProductConnect product="workers" resource={workers.find((row) => row.id === selectedId)?.name} />

      <ConsoleStatStrip
        items={[
          { label: 'Workers', value: workers.length },
          { label: 'Recorded', value: recorded },
          { label: 'Suspended', value: suspended },
          { label: 'Requests 24h', value: 'Not metered' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-1">
        <p className="text-xs font-semibold text-text-primary-v4">{backend.title}</p>
        <p className="text-[11px] text-text-secondary-v4 leading-relaxed">{backend.detail}</p>
        <p className="text-[11px] text-text-muted-v4">{meterDetail}</p>
        <p className="text-[11px] text-text-muted-v4">
          Help:{' '}
          <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>
            {CONTACT.email.support}
          </a>
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-signal/30 bg-signal/10 px-4 py-3 text-xs text-text-primary-v4">{notice}</div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-10 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading workers
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search workers or routes" />
            {filtered.length === 0 ? (
              <ConsoleEmpty
                title={workers.length === 0 ? 'No workers on this account' : 'No matching workers'}
                hint="Create a worker to store a name, planned route, and source. This does not start a global isolate fleet."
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
                    <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{row.name}</p>
                    <p className="text-[11px] text-text-muted-v4 mt-0.5 truncate">{row.route || 'No route stored'}</p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">{row.inventoryStatusLabel}</p>
                    <p className="text-[11px] text-amber-300 mt-0.5">{row.runtimeStatusLabel}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-3">
            {!selected ? (
              <ConsoleEmpty title="Select a worker" hint="Choose a worker to inspect stored source, inventory status, and logs." />
            ) : (
              <>
                <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                      <p className="text-[11px] text-text-muted-v4 mt-1">
                        {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                        {selected.updatedAt ? ` · updated ${selected.updatedAt.slice(0, 19).replace('T', ' ')}` : ''}
                      </p>
                      <p className="text-[11px] text-text-secondary-v4 mt-1">
                        {selected.scriptBytes} bytes of source stored. Runtime field is an inventory default, not a live isolate report.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ConsoleBtn onClick={() => void copyText('name', selected.name)}>
                        <Copy className="h-3.5 w-3.5" /> {copied === 'name' ? 'Copied name' : 'Copy name'}
                      </ConsoleBtn>
                      <ConsoleBtn onClick={() => void copyText('invoke', `${window.location.origin}/w/${selected.name}/`)}>
                        <Copy className="h-3.5 w-3.5" /> {copied === 'invoke' ? 'Copied URL' : 'Copy invoke URL'}
                      </ConsoleBtn>
                      <ConsoleBtn onClick={() => void invokeWorker()} disabled={busy || selected.inventoryStatus === 'suspended'}>
                        Invoke /w/{selected.name}/
                      </ConsoleBtn>
                      {selected.inventoryStatus === 'suspended' ? (
                        <ConsoleBtn onClick={() => void toggleWorker('resume_worker')} disabled={busy}>
                          <Play className="h-3.5 w-3.5" /> Resume inventory
                        </ConsoleBtn>
                      ) : (
                        <ConsoleBtn onClick={() => void toggleWorker('suspend_worker')} disabled={busy}>
                          <Pause className="h-3.5 w-3.5" /> Suspend inventory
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
                        Planned route
                        <input
                          value={editRoute}
                          onChange={(e) => setEditRoute(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <label className="block text-xs text-text-primary-v4">
                        Stored source
                        <textarea
                          value={editScript}
                          onChange={(e) => setEditScript(e.target.value)}
                          className="mt-1 w-full h-48 rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <ConsoleBtn variant="primary" onClick={() => void saveWorker()} disabled={busy}>
                        <Save className="h-3.5 w-3.5" /> Save source
                      </ConsoleBtn>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                  <p className="text-xs font-semibold text-text-primary-v4">Stored logs</p>
                  <p className="text-[11px] text-text-muted-v4">{logsDetail}</p>
                  {logs.length === 0 ? (
                    <ConsoleEmpty title="No stored logs" hint="This desk does not invent request traces or colo maps." />
                  ) : (
                    <div className="space-y-1 font-mono text-[11px] text-text-secondary-v4">
                      {logs.map((log) => (
                        <p key={log.id}>
                          {log.timestamp ? log.timestamp.slice(0, 19).replace('T', ' ') : '—'} {log.method} {log.path}{' '}
                          {log.statusCode ?? '—'} {log.message}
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

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary-v4">Create worker inventory</h3>
            <p className="text-[11px] text-text-secondary-v4">
              Saves a name, planned route, and source for this account. It does not deploy isolates worldwide.
            </p>
            <label className="block text-xs text-text-primary-v4">
              Name
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="auth-router"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Planned route
              <input
                value={newRoute}
                onChange={(e) => setNewRoute(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="/auth-router/*"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Source
              <textarea
                value={newScript}
                onChange={(e) => setNewScript(e.target.value)}
                className="mt-1 w-full h-32 rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
              />
            </label>
            {formError ? <p className="text-[11px] text-red-300">{formError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setShowCreate(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" onClick={() => void createWorker()} disabled={busy}>
                Save inventory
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
