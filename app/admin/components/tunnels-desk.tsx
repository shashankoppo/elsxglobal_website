'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Lock, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { TUNNEL_STATUSES } from '@/lib/tunnel/inventory';
import {
  adminApiError,
  summarizeTunnels,
  tunnelMatchesQuery,
  tunnelsInventoryEmptyCopy,
  type AdminTunnel,
} from '@/lib/admin/tunnelsDesk';

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function TunnelsDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [tunnels, setTunnels] = useState<AdminTunnel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('FRP ingress');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminTunnel | null>(null);
  const [managing, setManaging] = useState(false);

  const manageTunnel = async (verb: 'pause' | 'resume' | 'revoke') => {
    if (!selectedId) return;
    if (verb === 'revoke' && !window.confirm('Revoke this tunnel? The connector token will stop working.')) return;
    setManaging(true);
    try {
      const res = await adminFetch('manage-tunnel', { tunnelId: selectedId, verb });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'The tunnel could not be updated.'));
        return;
      }
      showToast('success', verb === 'revoke' ? 'Tunnel revoked.' : verb === 'pause' ? 'Tunnel paused.' : 'Tunnel resumed.');
      if (verb === 'revoke') setSelectedId(null);
      await loadInventory();
    } catch {
      showToast('error', 'The tunnel could not be updated.');
    } finally {
      setManaging(false);
    }
  };

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : tunnels.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeTunnels(tunnels), [tunnels]);
  const emptyCopy = tunnelsInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-tunnels-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTunnels([]);
        setError(adminApiError(json, 'Tunnel inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { tunnels?: AdminTunnel[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.tunnels) ? data.tunnels : [];
      setTunnels(list);
      setAdapterTitle(data?.adapterTitle || 'FRP ingress');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setTunnels([]);
      setError('Tunnel inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (tunnelId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-tunnels-inventory', { tunnelId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setDetailError(adminApiError(json, 'Tunnel detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Tunnel detail could not be loaded.'));
        return;
      }
      const data = (json as { data?: { tunnel?: AdminTunnel; adapterTitle?: string; adapterDetail?: string } }).data;
      setDetailRow(data?.tunnel || null);
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setDetailError('Tunnel detail could not be loaded.');
      showToast('error', 'Tunnel detail could not be loaded.');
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
    return tunnels.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return tunnelMatchesQuery(row, query);
    });
  }, [tunnels, query, status]);
  const desk = useAutoDesk(filtered, 'tunnels', { source: tunnels, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>VaultTunnels inventory</h1>
          <p>Staff view of customer tunnels. Empty means nothing is stored — tokens, hashes, and a live connector fleet are not shown.</p>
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
          { label: 'Tunnels', value: stats.tunnels },
          { label: 'Connector registered', value: stats.online },
          { label: 'Waiting / inventory', value: stats.waiting },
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
            placeholder="Search tunnel, owner email, tenant, hostname, or status…"
            aria-label="Search tunnels"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {TUNNEL_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : tunnels.length > 0 ? 'No matching tunnels' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : tunnels.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tunnel</th>
                  <th>Owner</th>
                  <th>Hostname</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {desk.visible.map((row) => (
                  <tr key={row.id} data-selected={selectedId === row.id || undefined} className="cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td>
                      <p className="font-medium">{row.name}</p>
                      <p className="console-mono text-text-muted-v4">{row.protocol} · {row.id.slice(0, 8)}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{(row.tenantId || row.userId).slice(0, 8) || '—'}</p>
                    </td>
                    <td className="console-mono text-[12px] max-w-[180px] truncate">{row.hostname || '—'}</td>
                    <td><span className="console-chip">{row.statusLabel}</span></td>
                    <td className="text-[12px]">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a tunnel for stored fields and ingress probe status.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.statusLabel} · stored {selected.storedStatus || '—'}</p>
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Protocol</dt><dd className="console-mono">{selected.protocol}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Subdomain</dt><dd className="console-mono">{selected.subdomain || '—'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Target</dt><dd className="console-mono break-all">{selected.target || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Local port</dt><dd className="console-mono">{selected.localPort ?? 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Remote port</dt><dd className="console-mono">{selected.remotePort ?? 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Public URL</dt><dd className="console-mono break-all">{selected.publicUrl || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Connected</dt><dd>{formatWhen(selected.connectedAt)}</dd></div>
                </dl>
                <p className="text-[12px] text-text-muted-v4">{selected.hostnameNote}</p>
                <div className="flex flex-wrap gap-2 border-t border-hairline pt-2">
                  <button type="button" className="console-btn" disabled={managing} onClick={() => void manageTunnel('pause')}>Pause</button>
                  <button type="button" className="console-btn" disabled={managing} onClick={() => void manageTunnel('resume')}>Resume</button>
                  <button type="button" className="console-btn" disabled={managing} onClick={() => void manageTunnel('revoke')}>Revoke</button>
                </div>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  Connector tokens are hashed after the customer sees them once at create. This desk never returns plaintext tokens or token hashes.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
