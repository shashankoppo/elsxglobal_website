'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, HardDrive, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  adminApiError,
  bucketMatchesQuery,
  summarizeStorageBuckets,
  type AdminStorageBucket,
  type AdminStorageObject,
} from '@/lib/admin/storageDesk';

export function StorageDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [buckets, setBuckets] = useState<AdminStorageBucket[]>([]);
  const [objects, setObjects] = useState<AdminStorageObject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [objectsLoading, setObjectsLoading] = useState(false);
  const [error, setError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Platform file store');
  const [adapterDetail, setAdapterDetail] = useState('');

  const selected = buckets.find((b) => b.id === selectedId) || null;
  const stats = useMemo(() => summarizeStorageBuckets(buckets), [buckets]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-storage-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBuckets([]);
        setError(adminApiError(json, 'Storage inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { buckets?: AdminStorageBucket[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.buckets) ? data.buckets : [];
      setBuckets(list);
      setAdapterTitle(data?.adapterTitle || 'Platform file store');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setBuckets([]);
      setError('Storage inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadObjects = useCallback(async (bucketId: string) => {
    setObjectsLoading(true);
    try {
      const res = await adminFetch('list-storage-inventory', { bucketId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setObjects([]);
        showToast('error', adminApiError(json, 'Bucket objects could not be loaded.'));
        return;
      }
      const data = (json as { data?: { objects?: AdminStorageObject[] } }).data;
      setObjects(Array.isArray(data?.objects) ? data.objects : []);
    } catch {
      setObjects([]);
      showToast('error', 'Bucket objects could not be loaded.');
    } finally {
      setObjectsLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) { setObjects([]); return; }
    void loadObjects(selectedId);
  }, [selectedId, loadObjects]);

  const filtered = useMemo(() => {
    return buckets.filter((b) => {
      if (status !== 'all' && b.status !== status) return false;
      return bucketMatchesQuery(b, query);
    });
  }, [buckets, query, status]);
  const desk = useAutoDesk(filtered, 'storage', { source: buckets, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>Object storage inventory</h1>
          <p>Staff view of customer buckets. Empty means nothing is stored — counts come from live object rows.</p>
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
          { label: 'Buckets', value: stats.buckets },
          { label: 'Objects', value: stats.objects },
          { label: 'Stored', value: stats.sizeLabel },
          { label: 'Suspended', value: stats.suspended },
        ].map((s) => (
          <div key={s.label} className="stat">
            <span className="label">{s.label}</span>
            <span className="value">{s.value}</span>
          </div>
        ))}
      </div>

      <div className="console-toolbar flex flex-wrap gap-2">
        <label className="console-search flex-1">
          <Search aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bucket, owner email, tenant, or id…"
            aria-label="Search storage buckets"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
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
          <p className="title">{error ? 'Inventory unavailable' : 'No buckets'}</p>
          <p className="hint">{error ? 'Retry after the database is reachable.' : 'Empty is correct — nothing is simulated.'}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bucket</th>
                  <th>Owner</th>
                  <th>Objects</th>
                  <th>Size</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((b) => (
                  <tr key={b.id} data-selected={selectedId === b.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(b.id)}>
                    <td>
                      <p className="font-medium">{b.name}</p>
                      <p className="console-mono text-text-muted-v4">{b.regionLabel}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{b.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{b.tenantId.slice(0, 8)}</p>
                    </td>
                    <td>{b.objects}</td>
                    <td>{b.sizeLabel}</td>
                    <td><span className="console-chip">{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a bucket for owner and object inventory.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><HardDrive className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                </div>
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerEmail || 'Email unavailable'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{selected.createdAt ? new Date(selected.createdAt).toLocaleString() : '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Objects</dt><dd>{selected.objects} · {selected.sizeLabel}{selected.countsSource === 'catalog' ? ' (catalog counters)' : ''}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Access</dt><dd>{selected.publicAccess ? 'Marked public in catalog' : 'Private catalog flag'}</dd></div>
                </dl>
                <div className="border-t border-hairline pt-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold mb-2">Object keys</p>
                  {objectsLoading ? (
                    <div className="flex justify-center py-6"><Loader2 className="h-4 w-4 animate-spin" /></div>
                  ) : objects.length === 0 ? (
                    <p className="text-[12px] text-text-muted-v4">No object rows for this bucket.</p>
                  ) : (
                    <ul className="space-y-1 max-h-[280px] overflow-auto">
                      {objects.map((o) => (
                        <li key={o.id} className="text-[12px] border-b border-hairline/60 pb-1">
                          <p className="console-mono break-all">{o.key}</p>
                          <p className="text-text-muted-v4">{o.sizeLabel} · {o.contentType} · {o.uploadedAt ? new Date(o.uploadedAt).toLocaleString() : '—'}</p>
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
