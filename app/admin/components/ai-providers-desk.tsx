'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, KeyRound, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  AI_PROVIDER_STATUSES,
  adminApiError,
  aiProvidersInventoryEmptyCopy,
  providerMatchesQuery,
  summarizeAiProviders,
  type AdminAiProvider,
} from '@/lib/admin/aiProvidersDesk';

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function AiProvidersDesk({
  showToast,
}: {
  showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [providers, setProviders] = useState<AdminAiProvider[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('LiteLLM runtime');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminAiProvider | null>(null);

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : providers.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeAiProviders(providers), [providers]);
  const emptyCopy = aiProvidersInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-ai-providers-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProviders([]);
        setError(adminApiError(json, 'AI provider inventory could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: { providers?: AdminAiProvider[]; adapterTitle?: string; adapterDetail?: string };
      }).data;
      const list = Array.isArray(data?.providers) ? data.providers : [];
      setProviders(list);
      setAdapterTitle(data?.adapterTitle || 'LiteLLM runtime');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setProviders([]);
      setError('AI provider inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (providerId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-ai-providers-inventory', { providerId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setDetailError(adminApiError(json, 'AI provider detail could not be loaded.'));
        showToast('error', adminApiError(json, 'AI provider detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: { provider?: AdminAiProvider; adapterTitle?: string; adapterDetail?: string };
      }).data;
      setDetailRow(data?.provider || null);
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setDetailError('AI provider detail could not be loaded.');
      showToast('error', 'AI provider detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void loadInventory(); }, [loadInventory]);
  useEffect(() => {
    if (!selectedId) {
      setDetailRow(null);
      setDetailError('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    return providers.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return providerMatchesQuery(row, query);
    });
  }, [providers, query, status]);
  const desk = useAutoDesk(filtered, 'ai-providers', { source: providers, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>AI providers inventory</h1>
          <p>
            Staff view of stored provider rows. Empty means nothing is stored. Keys stay masked.
            LiteLLM status comes from a live probe, not a simulated fleet.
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
          { label: 'Providers', value: stats.providers },
          { label: 'Operational', value: stats.operational },
          { label: 'Paused', value: stats.paused },
          { label: 'Tenant-scoped', value: stats.tenantScoped },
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
            placeholder="Search provider, owner email, tenant, model, or status…"
            aria-label="Search AI providers"
          />
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
        >
          <option value="all">All statuses</option>
          {AI_PROVIDER_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : providers.length > 0 ? 'No matching providers' : emptyCopy.title}</p>
          <p className="hint">
            {error
              ? emptyCopy.hint
              : providers.length > 0
                ? 'Search or status filter hid every stored row.'
                : emptyCopy.hint}
          </p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Owner</th>
                  <th>Status</th>
                  <th>Masked key</th>
                  <th>Models</th>
                  <th>Probe</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr
                    key={row.id}
                    data-selected={selectedId === row.id || undefined}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(row.id)}
                  >
                    <td>
                      <p className="font-medium">{row.providerLabel}</p>
                      <p className="console-mono text-text-muted-v4">{row.defaultModel || row.providerId || row.id.slice(0, 8)}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerLabel}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 12) || '—'}</p>
                    </td>
                    <td><span className="console-chip">{row.statusLabel}</span></td>
                    <td className="console-mono text-[12px]">{row.keyMasked}</td>
                    <td className="text-[12px]">{row.modelCount == null ? 'Not stored' : row.modelCount}</td>
                    <td className="text-[12px]">{row.runtimeStatus}</td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">
                Select a provider for stored non-secret fields and the LiteLLM probe.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    {selected.providerLabel}
                  </h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">
                    {selected.statusLabel} · stored {selected.status || '—'}
                  </p>
                </div>
                {detailLoading ? (
                  <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
                ) : null}
                {detailError ? (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{detailError}</div>
                ) : null}
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Owner</dt><dd>{selected.ownerLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Tenant</dt><dd className="console-mono break-all">{selected.tenantId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Provider id</dt><dd className="console-mono break-all">{selected.providerId || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Default model</dt><dd className="console-mono break-all">{selected.defaultModel || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Masked key</dt><dd className="console-mono">{selected.keyMasked}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Model count</dt><dd>{selected.modelCount == null ? 'Not stored' : selected.modelCount}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Spend limit</dt><dd>{selected.spendLimitUsd ?? 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Spend current</dt><dd>{selected.spendCurrentUsd ?? 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">TPM</dt><dd className="console-mono">{selected.rateLimitTpm || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">RPM</dt><dd className="console-mono">{selected.rateLimitRpm || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Probe</dt><dd>{selected.runtimeStatusLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Full provider keys and the LiteLLM master key never leave the server. This desk does not invent GPU capacity, cache savings, or a public AI hostname.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
