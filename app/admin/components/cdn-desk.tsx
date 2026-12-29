'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Globe, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { CDN_STATUSES } from '@/lib/cdn/inventory';
import {
  adminApiError,
  cdnInventoryEmptyCopy,
  policyMatchesQuery,
  summarizePolicies,
  type AdminCdnPolicy,
} from '@/lib/admin/cdnDesk';

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function CdnDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [policies, setPolicies] = useState<AdminCdnPolicy[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('VaultCDN');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailPolicy, setDetailPolicy] = useState<AdminCdnPolicy | null>(null);

  const selected = detailPolicy && detailPolicy.id === selectedId
    ? detailPolicy
    : policies.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizePolicies(policies), [policies]);
  const emptyCopy = cdnInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-cdn-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPolicies([]);
        setError(adminApiError(json, 'CDN inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { policies?: AdminCdnPolicy[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.policies) ? data.policies : [];
      setPolicies(list);
      setAdapterTitle(data?.adapterTitle || 'VaultCDN');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setPolicies([]);
      setError('CDN inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (policyId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-cdn-inventory', { policyId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailPolicy(null);
        setDetailError(adminApiError(json, 'CDN policy detail could not be loaded.'));
        showToast('error', adminApiError(json, 'CDN policy detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: {
          policy?: AdminCdnPolicy;
          adapterTitle?: string;
          adapterDetail?: string;
        };
      }).data;
      setDetailPolicy(data?.policy || null);
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailPolicy(null);
      setDetailError('CDN policy detail could not be loaded.');
      showToast('error', 'CDN policy detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailPolicy(null);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return policies.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return policyMatchesQuery(row, query);
    });
  }, [policies, query, status]);
  const desk = useAutoDesk(filtered, 'cdn', { source: policies, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultCDN inventory</h1>
          <p>
            Staff view of customer CDN policies. Empty means nothing is stored. Cache hits, a live
            edge push, and a PoP map are unpublished.
          </p>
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
          { label: 'Policies', value: stats.policies },
          { label: 'Draft', value: stats.draft },
          { label: 'Disabled', value: stats.disabled },
          { label: 'Cache hits', value: 'Unpublished' },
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
            placeholder="Search policy, domain, owner email, or tenant…"
            aria-label="Search CDN policies"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {CDN_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : policies.length > 0 ? 'No matching CDN policies' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : policies.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Owner</th>
                  <th>Domain</th>
                  <th>Cache TTL</th>
                  <th>Status</th>
                  <th>Adapter</th>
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
                    <td className="console-mono text-[12px]">{row.domain || 'No zone stored'}</td>
                    <td className="text-[12px]">{row.cacheTtlLabel}</td>
                    <td><span className="console-chip">{row.inventoryStatusLabel}</span></td>
                    <td className="text-[12px]">{row.adapterStatusLabel}</td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a policy for stored fields and adapter status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Globe className="h-3.5 w-3.5" />{selected.name}</h2>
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Org</dt><dd className="console-mono break-all">{selected.orgId || 'None stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Domain</dt><dd className="console-mono break-all">{selected.domain || 'No zone stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Origin</dt><dd className="console-mono break-all">{selected.originUrl || 'None stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Cache TTL</dt><dd>{selected.cacheTtlLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Provider</dt><dd className="console-mono">{selected.provider || 'manual'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">External id</dt><dd className="console-mono">{selected.externalId || 'None recorded'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Cache hits</dt><dd>Unpublished</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">PoP map</dt><dd>Unpublished</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">
                  This desk stores account policy inventory only. The CDN adapter is still later.
                  Cache hit rates, a live edge push, and a PoP map are not published.
                </p>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Policy create, update, and delete stay on the customer desk and Action Gateway. This desk does not purge caches or push to an edge fleet.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
