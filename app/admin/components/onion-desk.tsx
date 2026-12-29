'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import {
  onionRequestMatchesQuery,
  summarizeAdminOnionRequests,
  type AdminOnionRequest,
} from '@/lib/onion/fulfillment';
import { ONION_STATUSES, type OnionInventoryStatus } from '@/lib/onion/inventory-shared';
import { staffOnionMailStatusLabel } from '@/lib/onion/notify-shared';

function adminApiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function formatWhen(value: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function OnionDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [rows, setRows] = useState<AdminOnionRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hostnameDraft, setHostnameDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<OnionInventoryStatus>('pending_manual');

  const selected = rows.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeAdminOnionRequests(rows), [rows]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-onion-requests', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRows([]);
        setError(adminApiError(json, 'Onion hosting requests could not be loaded.'));
        return;
      }
      const data = (json as { data?: { requests?: AdminOnionRequest[] } }).data;
      const list = Array.isArray(data?.requests) ? data.requests : [];
      setRows(list);
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setRows([]);
      setError('Onion hosting requests could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected) {
      setHostnameDraft('');
      setStatusDraft('pending_manual');
      return;
    }
    setHostnameDraft(selected.onionHostname || '');
    setStatusDraft(selected.status);
  }, [selected]);

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      return onionRequestMatchesQuery(row, query);
    });
  }, [rows, query, statusFilter]);
  const desk = useAutoDesk(filtered, 'onion', { source: rows, skip: ['status'] });

  const fulfill = async () => {
    if (!selected) return;
    const hostname = hostnameDraft.trim();
    const payload: Record<string, unknown> = { id: selected.id, status: statusDraft };
    if (hostname) payload.onionHostname = hostname;
    if (!hostname && statusDraft === 'active') {
      showToast('error', 'Record a valid .onion hostname before marking this request active.');
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetch('fulfill-onion-request', payload);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'Onion request could not be updated.'));
        return;
      }
      const data = (json as { data?: { message?: string } }).data;
      showToast('success', data?.message || 'Onion request updated. No hostname was generated.');
      await load();
    } catch {
      showToast('error', 'Onion request could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  const resendMail = async () => {
    if (!selected?.canResendMail) return;
    setBusy(true);
    try {
      const res = await adminFetch('resend-onion-mail', { id: selected.id });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'Customer mail could not be resent.'));
        return;
      }
      const data = (json as { data?: { message?: string; customerNotice?: { mail?: string } } }).data;
      const mail = data?.customerNotice?.mail;
      showToast(mail === 'sent' ? 'success' : 'error', data?.message || 'Customer mail was not sent.');
      await load();
    } catch {
      showToast('error', 'Customer mail could not be resent.');
    } finally {
      setBusy(false);
    }
  };

  const clearRecordedHostname = async () => {
    if (!selected?.hostnameRecorded) return;
    const nextStatus = statusDraft === 'active' ? 'pending_manual' : statusDraft;
    setBusy(true);
    try {
      const res = await adminFetch('fulfill-onion-request', {
        id: selected.id,
        clearHostname: true,
        status: nextStatus,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'Recorded hostname could not be cleared.'));
        return;
      }
      const data = (json as { data?: { message?: string } }).data;
      showToast('success', data?.message || 'Recorded hostname cleared. Status cannot stay active without a hostname.');
      await load();
    } catch {
      showToast('error', 'Recorded hostname could not be cleared.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>Onion hosting fulfillment</h1>
          <p>
            Staff record the .onion hostname they actually provisioned. This desk does not generate addresses or operate
            Tor.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="console-btn">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="console-stat-strip">
        {[
          { label: 'Total', value: stats.total },
          { label: 'Pending staff', value: stats.pendingManual },
          { label: 'Hostname recorded', value: stats.hostnameRecorded },
          { label: 'Active', value: stats.active },
        ].map((stat) => (
          <div key={stat.label} className="stat">
            <span className="label">{stat.label}</span>
            <span className="value">{stat.value}</span>
          </div>
        ))}
      </div>

      <div className="console-toolbar flex flex-wrap gap-2">
        <label className="console-search flex-1">
          <Search aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, owner, hostname, target, or id…"
            aria-label="Search onion hosting requests"
          />
        </label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
          aria-label="Filter onion requests by status"
        >
          <option value="all">All statuses</option>
          {ONION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>
      <AutoToolbar desk={desk} noSearch />

      {error ? (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{error}</div>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : desk.filtered.length === 0 ? (
        <div className="console-empty">
          <AlertTriangle className="h-5 w-5 text-text-muted-v4 mb-1" />
          <p className="title">
            {error
              ? 'Inventory unavailable'
              : rows.length === 0
                ? 'No onion hosting requests'
                : 'No requests match this filter'}
          </p>
          <p className="hint">
            {error
              ? 'Retry after the database is reachable.'
              : rows.length === 0
                ? 'Empty is correct — customers file pending requests from the portal. Nothing is simulated.'
                : 'Clear search or status filter to see stored requests.'}
          </p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Owner</th>
                  <th>Hostname</th>
                  <th>Status</th>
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
                      <p className="font-medium">{row.name}</p>
                      <p className="console-mono text-text-muted-v4">{row.targetServiceId || 'No target service'}</p>
                    </td>
                    <td className="text-[12px]">
                      <p>{row.ownerEmail || 'Email unavailable'}</p>
                      <p className="console-mono text-text-muted-v4">{row.userId.slice(0, 8)}</p>
                    </td>
                    <td className="console-mono text-[12px]">{row.onionHostname || 'Not recorded'}</td>
                    <td>
                      <span className="console-chip">{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={desk} />
          </div>

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">
                Select a request to record the provisioned hostname and legal status.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold">{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                </div>
                <dl className="space-y-1.5 text-[12px]">
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Owner</dt>
                    <dd>{selected.ownerEmail || 'Email unavailable'}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">User id</dt>
                    <dd className="console-mono break-all">{selected.userId || '—'}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Target</dt>
                    <dd className="console-mono break-all">{selected.targetServiceId || 'Not recorded'}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Hostname</dt>
                    <dd className="console-mono break-all">{selected.onionHostname || 'Not recorded yet'}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Status</dt>
                    <dd>
                      {selected.status} · {selected.statusLabel}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Created</dt>
                    <dd>{formatWhen(selected.createdAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Updated</dt>
                    <dd>{formatWhen(selected.updatedAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Last notice</dt>
                    <dd>{selected.lastNoticeTitle || 'No customer notice yet'}</dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Last mail</dt>
                    <dd>
                      {staffOnionMailStatusLabel(selected.lastMailStatus)}
                      {selected.lastMailDetail ? ` · ${selected.lastMailDetail}` : ''}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2">
                    <dt className="text-text-muted-v4">Notice at</dt>
                    <dd>{formatWhen(selected.lastNoticeAt || '')}</dd>
                  </div>
                </dl>
                {selected.canResendMail ? (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} className="console-btn" onClick={() => void resendMail()}>
                      Resend mail
                    </button>
                    <p className="text-[11px] text-text-muted-v4 self-center">
                      Retries the last customer mail only. If SMTP is unset, mail stays unavailable.
                    </p>
                  </div>
                ) : null}

                <form
                  className="border-t border-hairline pt-3 space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void fulfill();
                  }}
                >
                  <label className="block text-[12px] space-y-1">
                    <span className="text-text-muted-v4">Recorded .onion hostname</span>
                    <input
                      value={hostnameDraft}
                      onChange={(e) => setHostnameDraft(e.target.value)}
                      placeholder="Paste the hostname you provisioned"
                      className="w-full px-2 py-1.5 rounded-md bg-background border border-border console-mono text-[12px]"
                      autoComplete="off"
                    />
                  </label>
                  <label className="block text-[12px] space-y-1">
                    <span className="text-text-muted-v4">Status</span>
                    <select
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as OnionInventoryStatus)}
                      className="w-full px-2 py-1.5 rounded-md bg-background border border-border text-[12px]"
                    >
                      {ONION_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-[11px] text-text-muted-v4">
                    Enter the hostname from the customer mapping you already created. Active requires a valid v2 or v3
                    .onion label. Statuses are pending_manual, provisioning, active, failed, and disabled. Replacing a
                    hostname notifies the customer again. Clearing a hostname cannot leave the request active.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={busy} className="console-btn">
                      {busy ? 'Saving…' : 'Save fulfillment'}
                    </button>
                    {selected.hostnameRecorded ? (
                      <button
                        type="button"
                        disabled={busy}
                        className="console-btn"
                        onClick={() => void clearRecordedHostname()}
                      >
                        Clear hostname
                      </button>
                    ) : null}
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
