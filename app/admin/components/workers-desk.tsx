'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Search, Zap } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { INVENTORY_STATUSES } from '@/lib/workers/inventory';
import {
  adminApiError,
  storedReplicasNote,
  summarizeWorkers,
  workerMatchesQuery,
  workersInventoryEmptyCopy,
  type AdminWorker,
  type AdminWorkerDeployment,
  type AdminWorkerLog,
} from '@/lib/admin/workersDesk';

type DetailCopy = { collected?: boolean; detail?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function WorkersDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [workers, setWorkers] = useState<AdminWorker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Workerd adapter');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [logs, setLogs] = useState<AdminWorkerLog[]>([]);
  const [deployments, setDeployments] = useState<AdminWorkerDeployment[]>([]);
  const [logsMeta, setLogsMeta] = useState<DetailCopy>({});
  const [deploymentsMeta, setDeploymentsMeta] = useState<DetailCopy>({});
  const [detailWorker, setDetailWorker] = useState<AdminWorker | null>(null);

  const selected = detailWorker && detailWorker.id === selectedId
    ? detailWorker
    : workers.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeWorkers(workers), [workers]);
  const emptyCopy = workersInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-workers-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWorkers([]);
        setError(adminApiError(json, 'Workers inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { workers?: AdminWorker[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.workers) ? data.workers : [];
      setWorkers(list);
      setAdapterTitle(data?.adapterTitle || 'Workerd adapter');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setWorkers([]);
      setError('Workers inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (workerId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-workers-inventory', { workerId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLogs([]);
        setDeployments([]);
        setDetailWorker(null);
        setDetailError(adminApiError(json, 'Worker detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Worker detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          worker?: AdminWorker;
          logs?: AdminWorkerLog[];
          deployments?: AdminWorkerDeployment[];
          logsMeta?: DetailCopy;
          deploymentsMeta?: DetailCopy;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailWorker(data?.worker || null);
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
      setDeployments(Array.isArray(data?.deployments) ? data.deployments : []);
      setLogsMeta(data?.logsMeta || {});
      setDeploymentsMeta(data?.deploymentsMeta || {});
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setLogs([]);
      setDeployments([]);
      setDetailWorker(null);
      setDetailError('Worker detail could not be loaded.');
      showToast('error', 'Worker detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setLogs([]);
      setDeployments([]);
      setDetailWorker(null);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return workers.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return workerMatchesQuery(row, query);
    });
  }, [workers, query, status]);
  const desk = useAutoDesk(filtered, 'workers', { source: workers, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultWorkers inventory</h1>
          <p>Staff view of customer workers. Empty means nothing is stored — live isolates are not invented.</p>
          <p className="text-[12px] text-muted-foreground mt-1">
            <span className="font-medium text-foreground">{adapterTitle}.</span> {adapterDetail}
          </p>
        </div>
        <button type="button" onClick={() => void loadInventory()} className="console-btn">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="console-stat-strip">
        {[
          { label: 'Workers', value: stats.workers },
          { label: 'Recorded', value: stats.recorded },
          { label: 'Suspended', value: stats.suspended },
          { label: 'Stored source', value: stats.sourceSizeLabel },
        ].map((item) => (
          <div key={item.label} className="stat">
            <span className="label">{item.label}</span>
            <span className="value">{item.value}</span>
          </div>
        ))}
      </div>

      <div className="console-toolbar flex flex-wrap gap-2">
        <label className="console-search flex-1">
          <Search aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search worker, owner email, tenant, or planned route…"
            aria-label="Search workers"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {INVENTORY_STATUSES.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>
      <AutoToolbar desk={desk} noSearch />

      {error ? (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{error}</div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : desk.filtered.length === 0 ? (
        <div className="console-empty">
          <AlertTriangle className="h-5 w-5 text-text-muted-v4 mb-1" />
          <p className="title">{error ? emptyCopy.title : workers.length > 0 ? 'No matching workers' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : workers.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Worker</th>
                  <th>Owner</th>
                  <th>Planned route</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium">{row.name}</p>
                      <p className="console-mono text-text-muted-v4">{row.id.slice(0, 8)}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 8) || '—'}</p>
                    </td>
                    <td className="console-mono text-[12px] max-w-[180px] truncate">{row.route || '—'}</td>
                    <td><span className="console-chip">{row.status}</span></td>
                    <td className="text-[12px]">{row.sourceSizeLabel}</td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a worker for stored fields and adapter status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Zap className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}</p>
                </div>
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerEmail || 'Email unavailable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Route</dt><dd className="console-mono break-all">{selected.route || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Runtime</dt><dd className="console-mono">{selected.runtimeStored}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Limits</dt><dd>{selected.memoryLimitMb} MB · {selected.cpuLimitMs} ms</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Source</dt><dd>{selected.sourceSizeLabel}{selected.sourceHash ? ` · ${selected.sourceHash.slice(0, 12)}` : ''}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">{storedReplicasNote(selected.replicasStored)}</p>
                {detailError ? (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{detailError}</div>
                ) : null}
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Source preview</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Stored source could not be read.</p>
                  ) : selected.sourcePreview ? (
                    <pre className="console-mono text-[11px] whitespace-pre-wrap max-h-[140px] overflow-auto">{selected.sourcePreview}</pre>
                  ) : (
                    <p className="text-[12px] text-text-muted-v4">No source preview is available. Full customer source is not dumped on this desk.</p>
                  )}
                </div>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored deployments</p>
                  {detailLoading ? null : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Deployment rows could not be read.</p>
                  ) : deployments.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{deploymentsMeta.detail || 'No deployment rows are stored for this worker. The desk does not invent deploys.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[140px] overflow-auto">
                      {deployments.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p>{item.version || 'Unnamed version'} · {item.status || 'stored'}</p>
                          <p className="text-text-muted-v4 console-mono">{item.codeHash || 'No hash stored'} · {formatWhen(item.deployedAt)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored logs</p>
                  {detailLoading ? null : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Worker logs could not be read.</p>
                  ) : logs.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{logsMeta.detail || 'No execution logs are stored for this worker. The desk does not invent request traces.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[140px] overflow-auto">
                      {logs.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p className="console-mono">{item.level} {item.method} {item.path}</p>
                          <p className="text-text-muted-v4">{item.message} · {formatWhen(item.timestamp)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
