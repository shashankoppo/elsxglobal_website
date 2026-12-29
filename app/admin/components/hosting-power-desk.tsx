'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Pause, Play, RefreshCw, Search, Zap } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  adminApiError,
  hostingPowerInventoryEmptyCopy,
  hostingServiceMatchesQuery,
  powerActionAllowed,
  summarizeHostingServices,
  type AdminHostingService,
} from '@/lib/admin/hostingPowerDesk';

const STATUS_FILTERS = ['all', 'pending_provisioning', 'provisioning', 'active', 'running', 'stopped', 'suspended', 'terminated'];

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function HostingPowerDesk({
  showToast,
}: {
  showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [services, setServices] = useState<AdminHostingService[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Hosting power inventory');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminHostingService | null>(null);

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : services.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeHostingServices(services), [services]);
  const emptyCopy = hostingPowerInventoryEmptyCopy(Boolean(error));
  const powerEnabled = Boolean(selected && powerActionAllowed(selected) && !busy);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-hosting-power-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServices([]);
        setError(adminApiError(json, 'Hosting service inventory could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: { services?: AdminHostingService[]; adapterTitle?: string; adapterDetail?: string };
      }).data;
      const list = Array.isArray(data?.services) ? data.services : [];
      setServices(list);
      setAdapterTitle(data?.adapterTitle || 'Hosting power inventory');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setServices([]);
      setError('Hosting service inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (serviceId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-hosting-power-inventory', { serviceId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setDetailError(adminApiError(json, 'Hosting service detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Hosting service detail could not be loaded.'));
        return;
      }
      const data = (json as {
        data?: { service?: AdminHostingService; adapterTitle?: string; adapterDetail?: string };
      }).data;
      setDetailRow(data?.service || null);
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setDetailError('Hosting service detail could not be loaded.');
      showToast('error', 'Hosting service detail could not be loaded.');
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
    return services.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return hostingServiceMatchesQuery(row, query);
    });
  }, [services, query, status]);
  const desk = useAutoDesk(filtered, 'hosting-power', { source: services, skip: ['status'] });

  const runPower = async (command: 'start' | 'restart' | 'stop' | 'suspend' | 'snapshot') => {
    if ((command === 'restart' || command === 'stop' || command === 'suspend') && !window.confirm(`Run ${command} on this hosting service?`)) return;
    if (!selected) return;
    if (!powerActionAllowed(selected)) {
      showToast('error', 'Power is not live on this service. Staff-managed rows stay on ticket follow-up.');
      return;
    }
    if ((command === 'restart' || command === 'stop' || command === 'suspend') && !window.confirm(`Run ${command} on this hosting service?`)) return;
    setBusy(true);
    try {
      const res = await adminFetch('admin-service-power', {
        serviceId: selected.id,
        command,
        snapshotName: command === 'snapshot' ? `admin_${Date.now()}` : undefined,
      });
      const json = await res.json().catch(() => ({} as { error?: string; message?: string; applied?: string }));
      if (!res.ok || json.applied === 'record') {
        showToast(
          'error',
          adminApiError(json, json.message || `Power ${command} did not run on a live adapter.`),
        );
        return;
      }
      showToast('success', json.message || `Host accepted ${command}.`);
      await loadInventory();
      await loadDetail(selected.id);
    } catch {
      showToast('error', `Power ${command} failed.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>Service power ops</h1>
          <p>
            Staff view of stored hosting services. Empty means nothing is stored.
            Power runs only when a live adapter is assigned. Passwords stay off this desk.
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
          { label: 'Services', value: stats.services },
          { label: 'Staff-managed', value: stats.staffManaged },
          { label: 'Power live', value: stats.powerLive },
          { label: 'Awaiting credentials', value: stats.pendingCredentials },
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
            placeholder="Search owner email, tenant, hostname, plan, location, or adapter…"
            aria-label="Search hosting services"
          />
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
        >
          {STATUS_FILTERS.map((value) => (
            <option key={value} value={value}>{value === 'all' ? 'All statuses' : value}</option>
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
          <p className="title">{error ? emptyCopy.title : services.length > 0 ? 'No matching services' : emptyCopy.title}</p>
          <p className="hint">
            {error
              ? emptyCopy.hint
              : services.length > 0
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
                  <th>Hostname</th>
                  <th>Owner</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Location</th>
                  <th>Fulfillment</th>
                  <th>Power</th>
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
                      <p className="font-medium">{row.hostname}</p>
                      <p className="console-mono text-text-muted-v4">{row.id.slice(0, 8)}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerLabel}</p>
                      <p className="console-mono text-text-muted-v4">{row.tenantId.slice(0, 12) || '—'}</p>
                    </td>
                    <td className="text-[12px]">{row.planName}</td>
                    <td><span className="console-chip">{row.status}</span></td>
                    <td className="text-[12px]">{row.location}</td>
                    <td className="text-[12px]">{row.fulfillmentLabel}</td>
                    <td className="text-[12px]">{row.powerLive ? 'Live' : 'Not live'}</td>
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
                Select a service for stored non-secret fields and adapter power status.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5" />
                    {selected.hostname}
                  </h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">
                    {selected.status} · {selected.powerStatusLabel}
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Plan</dt><dd>{selected.planName}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Location</dt><dd>{selected.location}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Fulfillment</dt><dd>{selected.fulfillmentLabel} ({selected.fulfillmentMode})</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Adapter</dt><dd>{selected.adapterLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Credentials</dt><dd>{selected.credentialLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Console</dt><dd className="console-mono break-all">{selected.consoleUrl || (selected.consoleBound ? 'Bound; launch URL not available' : 'Not bound')}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">IPv4</dt><dd className="console-mono">{selected.ipAddress || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">OS template</dt><dd>{selected.osTemplate || 'Not stored'}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Allocation</dt><dd>{selected.vcpu} · {selected.ram} · {selected.disk}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Firewall</dt><dd>Not live</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">OS reinstall</dt><dd>Not live</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Telemetry</dt><dd>Not collected</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                </dl>
                {selected.staffManaged || !selected.powerLive ? (
                  <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                    Staff-managed rows stay on ticket follow-up.{' '}
                    <Link href="/admin/services/" className="text-signal hover:underline">Credential delivery</Link>
                    {' · '}
                    <Link href="/admin/tickets/" className="text-signal hover:underline">Support tickets</Link>
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-1 border-t border-hairline pt-2">
                  <button type="button" disabled={!powerEnabled} onClick={() => void runPower('start')} className="console-btn h-7" title={powerEnabled ? 'Start' : 'Power is not live'}>
                    <Play className="h-3 w-3" /> Start
                  </button>
                  <button type="button" disabled={!powerEnabled} onClick={() => void runPower('restart')} className="console-btn h-7" title={powerEnabled ? 'Restart' : 'Power is not live'}>
                    Restart
                  </button>
                  <button type="button" disabled={!powerEnabled} onClick={() => void runPower('suspend')} className="console-btn h-7" title={powerEnabled ? 'Suspend' : 'Power is not live'}>
                    <Pause className="h-3 w-3" /> Suspend
                  </button>
                  <button type="button" disabled={!powerEnabled} onClick={() => void runPower('snapshot')} className="console-btn h-7" title={powerEnabled ? 'Snapshot' : 'Power is not live'}>
                    Snapshot
                  </button>
                </div>
                <p className="text-[12px] text-text-muted-v4">
                  Power buttons stay disabled until the stored adapter reports live. Terminate stays off this desk.
                  Full passwords are delivered on the Services desk, never listed here.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
