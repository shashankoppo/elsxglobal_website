'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Search } from 'lucide-react';
import {
  adminApiError,
  catalogInventoryEmptyCopy,
  catalogRecordMatchesQuery,
  staffCatalogBackendCopy,
  summarizeCatalogRecords,
  type AdminCatalogEvent,
  type AdminCatalogRecord,
} from '@/lib/admin/catalogDesk';

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

async function catalogGet(params: Record<string, string>) {
  const search = new URLSearchParams(params);
  return fetch(`/api/admin/catalog/?${search.toString()}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
  });
}

export function CatalogInventoryDesk({
  kind,
  label,
  canWrite,
  showToast,
}: {
  kind: string;
  label: string;
  canWrite: boolean;
  showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const [records, setRecords] = useState<AdminCatalogRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [honesty, setHonesty] = useState(staffCatalogBackendCopy(label));
  const [detail, setDetail] = useState<AdminCatalogRecord | null>(null);
  const [events, setEvents] = useState<AdminCatalogEvent[]>([]);
  const [writeAllowed, setWriteAllowed] = useState(canWrite);

  const emptyCopy = catalogInventoryEmptyCopy(Boolean(error));
  const filtered = useMemo(() => {
    return records.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return catalogRecordMatchesQuery(row, query);
    });
  }, [records, query, status]);
  const stats = useMemo(() => summarizeCatalogRecords(records), [records]);
  const selected = detail && detail.id === selectedId
    ? detail
    : records.find((row) => row.id === selectedId) || null;

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await catalogGet({ kind });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRecords([]);
        setError(adminApiError(json, 'Catalog inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { records?: AdminCatalogRecord[]; honesty?: typeof honesty; canWrite?: boolean } }).data;
      const list = Array.isArray(data?.records) ? data.records : [];
      setRecords(list);
      if (data?.honesty) setHonesty(data.honesty);
      if (typeof data?.canWrite === 'boolean') setWriteAllowed(data.canWrite);
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setRecords([]);
      setError('Catalog inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [kind]);

  const loadDetail = useCallback(async (recordId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await catalogGet({ kind, id: recordId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetail(null);
        setEvents([]);
        setDetailError(adminApiError(json, 'Catalog record could not be opened.'));
        return;
      }
      const data = (json as { data?: { record?: AdminCatalogRecord; events?: AdminCatalogEvent[]; canWrite?: boolean } }).data;
      setDetail(data?.record || null);
      setEvents(Array.isArray(data?.events) ? data.events : []);
      if (typeof data?.canWrite === 'boolean') setWriteAllowed(data.canWrite);
    } catch {
      setDetail(null);
      setEvents([]);
      setDetailError('Catalog record could not be opened.');
    } finally {
      setDetailLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else {
      setDetail(null);
      setEvents([]);
    }
  }, [selectedId, loadDetail]);

  const runAction = async (action: 'disable' | 'enable' | 'delete') => {
    if (!selected || !writeAllowed) return;
    if (action === 'delete' && !window.confirm(`Delete stored catalog record ${selected.name}? This removes the inventory row.`)) {
      return;
    }
    setActing(true);
    try {
      const res = await fetch('/api/admin/catalog/', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, id: selected.id, action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', adminApiError(json, 'The catalog action was not saved.'));
        return;
      }
      showToast('success', action === 'delete' ? 'Catalog record deleted' : `Catalog record ${action}d`);
      await loadInventory();
    } catch {
      showToast('error', 'The catalog action was not saved.');
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="console-header">
        <div>
          <h1>{label}</h1>
          <p className="text-[13px] text-muted-foreground mt-1">{honesty.detail}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadInventory()}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[12.5px]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Records</div>
          <div className="text-lg font-semibold">{stats.total}</div>
        </div>
        <div className="rounded-lg border border-border p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Recorded</div>
          <div className="text-lg font-semibold">{stats.recorded}</div>
        </div>
        <div className="rounded-lg border border-border p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Disabled</div>
          <div className="text-lg font-semibold">{stats.disabled}</div>
        </div>
        <div className="rounded-lg border border-border p-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Owners</div>
          <div className="text-lg font-semibold">{stats.owners}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, owner, status"
            className="h-8 w-full rounded-md border border-border bg-background pl-7 pr-2 text-[12.5px]"
          />
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-[12.5px]"
        >
          <option value="all">All statuses</option>
          <option value="recorded">Recorded</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[13px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-400" />
          <div>
            <div className="font-medium">{emptyCopy.title}</div>
            <p className="text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading catalog inventory
        </div>
      ) : filtered.length === 0 && !error ? (
        <div className="rounded-lg border border-border p-6 text-[13px]">
          <div className="font-medium">{emptyCopy.title}</div>
          <p className="mt-1 text-muted-foreground">{emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Owner</th>
                  <th className="px-3 py-2 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr
                    key={row.id}
                    className={`cursor-pointer border-b border-border/60 ${row.id === selectedId ? 'bg-muted/40' : 'hover:bg-muted/20'}`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.name}</div>
                      {row.environment ? <div className="text-[11px] text-muted-foreground">{row.environment}</div> : null}
                    </td>
                    <td className="px-3 py-2">{row.statusLabel}</td>
                    <td className="px-3 py-2">
                      <div>{row.ownerEmail || 'Owner email not loaded'}</div>
                      <div className="text-[11px] text-muted-foreground">{row.ownerId}</div>
                    </td>
                    <td className="px-3 py-2">{formatWhen(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-border p-4 text-[12.5px]">
            {detailLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening record
              </div>
            ) : detailError ? (
              <p className="text-amber-300">{detailError}</p>
            ) : selected ? (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Record</div>
                  <div className="text-base font-semibold">{selected.name}</div>
                </div>
                <dl className="space-y-1.5">
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">Status</dt><dd>{selected.statusLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">Owner</dt><dd>{selected.ownerEmail || selected.ownerId}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">Revision</dt><dd>{selected.revision}</dd></div>
                </dl>
                {Object.keys(selected.metadata).length ? (
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">Stored fields</div>
                    <dl className="space-y-1">
                      {Object.entries(selected.metadata).map(([key, value]) => (
                        <div key={key} className="grid grid-cols-[7rem_1fr] gap-2">
                          <dt className="text-muted-foreground">{key}</dt>
                          <dd className="break-all">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <p className="text-muted-foreground">No extra stored fields on this record.</p>
                )}
                {writeAllowed ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {selected.status === 'disabled' ? (
                      <button type="button" disabled={acting} onClick={() => void runAction('enable')} className="h-8 rounded-md border border-border px-2.5">
                        Enable
                      </button>
                    ) : (
                      <button type="button" disabled={acting} onClick={() => void runAction('disable')} className="h-8 rounded-md border border-border px-2.5">
                        Disable
                      </button>
                    )}
                    <button type="button" disabled={acting} onClick={() => void runAction('delete')} className="h-8 rounded-md border border-border px-2.5 text-red-400">
                      Delete
                    </button>
                  </div>
                ) : (
                  <p className="text-muted-foreground">This staff role can view inventory. Writes need cloud inventory permission.</p>
                )}
                <div>
                  <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">Stored events</div>
                  {events.length ? (
                    <ul className="space-y-1">
                      {events.map((event) => (
                        <li key={event.id}>
                          {event.action} · {event.outcome} · {formatWhen(event.createdAt)}
                          {event.detail ? ` · ${event.detail}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">No stored events for this record.</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">Select a record to view stored fields.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
