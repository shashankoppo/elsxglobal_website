'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Globe, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { PROJECT_STATUSES } from '@/lib/pages/inventory';
import {
  adminApiError,
  pagesInventoryEmptyCopy,
  previewHrefForProject,
  projectMatchesQuery,
  summarizePagesProjects,
  type AdminPagesDeployment,
  type AdminPagesProject,
} from '@/lib/admin/pagesDesk';

type DetailCopy = { collected?: boolean; detail?: string };

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function PagesDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [projects, setProjects] = useState<AdminPagesProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Pages builder');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [deployments, setDeployments] = useState<AdminPagesDeployment[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [deploymentsMeta, setDeploymentsMeta] = useState<DetailCopy>({});
  const [logsMeta, setLogsMeta] = useState<DetailCopy>({});

  const selected = projects.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizePagesProjects(projects), [projects]);
  const emptyCopy = pagesInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-pages-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProjects([]);
        setError(adminApiError(json, 'Pages inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { projects?: AdminPagesProject[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.projects) ? data.projects : [];
      setProjects(list);
      setAdapterTitle(data?.adapterTitle || 'Pages builder');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setProjects([]);
      setError('Pages inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (projectId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-pages-inventory', { projectId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeployments([]);
        setLogs([]);
        setDetailError(adminApiError(json, 'Project detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Project detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          deployments?: AdminPagesDeployment[];
          logs?: string[];
          deploymentsMeta?: DetailCopy;
          logsMeta?: DetailCopy;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDeployments(Array.isArray(data?.deployments) ? data.deployments : []);
      setLogs(Array.isArray(data?.logs) ? data.logs : []);
      setDeploymentsMeta(data?.deploymentsMeta || {});
      setLogsMeta(data?.logsMeta || {});
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDeployments([]);
      setLogs([]);
      setDetailError('Project detail could not be loaded.');
      showToast('error', 'Project detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDeployments([]);
      setLogs([]);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return projects.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return projectMatchesQuery(row, query);
    });
  }, [projects, query, status]);
  const desk = useAutoDesk(filtered, 'pages', { source: projects, skip: ['status'] });

  const previewHref = selected ? previewHrefForProject(selected) : null;

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultPages inventory</h1>
          <p>Staff view of customer projects. Empty means nothing is stored — preview URLs are not invented.</p>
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
          { label: 'Projects', value: stats.projects },
          { label: 'Stored hostnames', value: stats.withStoredHostname },
          { label: 'Marked live', value: stats.liveMarked },
          { label: 'Error recorded', value: stats.errorMarked },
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
            placeholder="Search project, owner email, tenant, git remote, or branch…"
            aria-label="Search Pages projects"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {PROJECT_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : projects.length > 0 ? 'No matching projects' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : projects.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Owner</th>
                  <th>Git</th>
                  <th>Branch</th>
                  <th>Status</th>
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
                      <p className="console-mono text-text-muted-v4">{(row.tenantId || row.userId).slice(0, 8) || '—'}</p>
                    </td>
                    <td className="console-mono text-[12px] max-w-[180px] truncate">{row.gitRepo || '—'}</td>
                    <td className="console-mono text-[12px]">{row.branch}</td>
                    <td><span className="console-chip">{row.status}</span></td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a project for stored fields and builder status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Globe className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}</p>
                </div>
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerEmail || 'Email unavailable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || selected.userId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Git remote</dt><dd className="console-mono break-all">{selected.gitRepo || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Branch</dt><dd className="console-mono">{selected.branch}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Build</dt><dd className="console-mono break-all">{selected.buildCommand || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Output</dt><dd className="console-mono">{selected.outputDir || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Last deploy</dt><dd>{formatWhen(selected.lastDeployAt)}</dd></div>
                </dl>
                {previewHref ? (
                  <a href={previewHref} target="_blank" rel="noreferrer" className="text-[12px] text-signal hover:underline break-all">
                    {selected.hostnameNote}
                  </a>
                ) : (
                  <p className="text-[12px] text-text-muted-v4">{selected.hostnameNote}</p>
                )}
                {detailError ? (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{detailError}</div>
                ) : null}
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored deployments</p>
                  {detailLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Deployment rows could not be read.</p>
                  ) : deployments.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{deploymentsMeta.detail || 'No deployment rows are stored for this project. The desk does not invent builds or preview URLs.'}</p>
                  ) : (
                    <ul className="space-y-1 max-h-[180px] overflow-auto">
                      {deployments.map((item) => (
                        <li key={item.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p>{item.statusLabel}</p>
                          <p className="text-text-muted-v4 console-mono">{item.commitHash || 'No commit stored'} · {formatWhen(item.createdAt)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Stored logs</p>
                  {detailLoading ? null : detailError ? (
                    <p className="text-[12px] text-text-muted-v4">Build logs could not be read.</p>
                  ) : logs.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">{logsMeta.detail || 'No build log is stored for this project. A builder is not publishing logs to this desk.'}</p>
                  ) : (
                    <pre className="console-mono text-[11px] whitespace-pre-wrap max-h-[140px] overflow-auto">{logs.join('\n')}</pre>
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
