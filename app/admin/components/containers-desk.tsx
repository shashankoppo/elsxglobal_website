'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Search, Server } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { NAMESPACE_STATUSES } from '@/lib/containers/inventory';
import {
  adminApiError,
  containersInventoryEmptyCopy,
  namespaceMatchesQuery,
  staffQuotaNote,
  summarizeNamespaces,
  type AdminContainerNamespace,
  type AdminContainerWorkload,
} from '@/lib/admin/containersDesk';

type DetailCopy = { available?: boolean; collected?: boolean; detail?: string; title?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function ContainersDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [namespaces, setNamespaces] = useState<AdminContainerNamespace[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Container orchestrator');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminContainerNamespace | null>(null);
  const [workloads, setWorkloads] = useState<AdminContainerWorkload[]>([]);
  const [workloadsMeta, setWorkloadsMeta] = useState<DetailCopy>({});
  const [logsMeta, setLogsMeta] = useState<DetailCopy>({});
  const [metersDetail, setMetersDetail] = useState('');

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : namespaces.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeNamespaces(namespaces), [namespaces]);
  const emptyCopy = containersInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-containers-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNamespaces([]);
        setError(adminApiError(json, 'Container inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { namespaces?: AdminContainerNamespace[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.namespaces) ? data.namespaces : [];
      setNamespaces(list);
      setAdapterTitle(data?.adapterTitle || 'Container orchestrator');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setNamespaces([]);
      setError('Container inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (namespaceId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-containers-inventory', { namespaceId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setWorkloads([]);
        setDetailError(adminApiError(json, 'Namespace detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Namespace detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          namespace?: AdminContainerNamespace;
          workloads?: AdminContainerWorkload[];
          workloadsMeta?: DetailCopy;
          logsMeta?: DetailCopy;
          meters?: { detail?: string };
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailRow(data?.namespace || null);
      setWorkloads(Array.isArray(data?.workloads) ? data.workloads : []);
      setWorkloadsMeta(data?.workloadsMeta || {});
      setLogsMeta(data?.logsMeta || {});
      setMetersDetail(data?.meters?.detail || '');
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setWorkloads([]);
      setDetailError('Namespace detail could not be loaded.');
      showToast('error', 'Namespace detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailRow(null);
      setWorkloads([]);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return namespaces.filter((row) => {
      if (status !== 'all' && row.inventoryStatus !== status) return false;
      return namespaceMatchesQuery(row, query);
    });
  }, [namespaces, query, status]);
  const desk = useAutoDesk(filtered, 'containers', { source: namespaces, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultContainers inventory</h1>
          <p>Staff view of customer namespaces. Empty means nothing is stored — live pods, kubeconfigs, and replica counts are not shown.</p>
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
          { label: 'Namespaces', value: stats.namespaces },
          { label: 'Inventory recorded', value: stats.recorded },
          { label: 'Pending orchestrator', value: stats.pending },
          { label: 'Suspended', value: stats.suspended },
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
            placeholder="Search namespace, owner email, tenant, plan, or image…"
            aria-label="Search container namespaces"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {NAMESPACE_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : namespaces.length > 0 ? 'No matching namespaces' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : namespaces.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Namespace</th>
                  <th>Owner</th>
                  <th>Plan / image</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium">{row.displayName || row.namespace}</p>
                      <p className="console-mono text-text-muted-v4">{row.namespace || row.name}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{(row.tenantId || row.userId).slice(0, 8) || '—'}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.plan}</p>
                      <p className="console-mono text-text-muted-v4 max-w-[180px] truncate">{row.imageSummary || 'No image stored'}</p>
                    </td>
                    <td><span className="console-chip">{row.inventoryStatusLabel}</span></td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a namespace for stored fields and orchestrator probe status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Server className="h-3.5 w-3.5" />{selected.displayName || selected.namespace}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}</p>
                </div>
                {detailLoading ? (
                  <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                ) : null}
                {detailError ? (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{detailError}</div>
                ) : null}
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerEmail || 'Email unavailable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || selected.userId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Namespace</dt><dd className="console-mono">{selected.namespace || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Plan</dt><dd>{selected.plan} · {selected.planId}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Quota</dt><dd>{staffQuotaNote(selected)}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">{metersDetail || 'CPU, memory, pod counts, and observed replicas are not metered on this desk.'}</p>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored workloads</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Workload rows could not be read.</p>
                  ) : workloadsMeta.available === false ? (
                    <p className="text-[12px] text-text-muted-v4">{workloadsMeta.detail}</p>
                  ) : workloads.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{workloadsMeta.detail || 'No workload rows are stored for this namespace. The desk does not invent pods or replica counts.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[180px] overflow-auto">
                      {workloads.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p className="font-medium">{item.name}</p>
                          <p className="console-mono text-text-muted-v4 break-all">{item.image || 'No image stored'}</p>
                          <p className="text-text-muted-v4">
                            Requested replicas {item.requestedReplicas ?? 'not stored'} · port {item.containerPort ?? 'not stored'} · {item.runtimeStatusLabel}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  {logsMeta.detail || 'Container logs are not collected on this control plane. The desk does not invent stdout lines.'}
                </p>
                <p className="text-[12px] text-text-muted-v4">
                  Kubeconfigs, bearer tokens, and registry passwords are never returned. A probe answer is not a live pod inventory.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
