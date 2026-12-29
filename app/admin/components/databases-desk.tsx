'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Database, Loader2, RefreshCw, Search } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { DATABASE_STATUSES } from '@/lib/managed-db/inventory';
import {
  adminApiError,
  databaseMatchesQuery,
  databasesInventoryEmptyCopy,
  storedConnectionNote,
  summarizeManagedDatabases,
  type AdminManagedDatabase,
} from '@/lib/admin/databasesDesk';

function formatWhen(value: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN');
}

export function DatabasesDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [databases, setDatabases] = useState<AdminManagedDatabase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [adapterTitle, setAdapterTitle] = useState('Managed database inventory');
  const [adapterDetail, setAdapterDetail] = useState('');
  const [detailRow, setDetailRow] = useState<AdminManagedDatabase | null>(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('');
  const [databaseName, setDatabaseName] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState('');

  const selected = detailRow && detailRow.id === selectedId
    ? detailRow
    : databases.find((row) => row.id === selectedId) || null;
  const stats = useMemo(() => summarizeManagedDatabases(databases), [databases]);
  const emptyCopy = databasesInventoryEmptyCopy(Boolean(error));

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('list-managed-db-inventory', {});
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDatabases([]);
        setError(adminApiError(json, 'Managed database inventory could not be loaded.'));
        return;
      }
      const data = (json as { data?: { databases?: AdminManagedDatabase[]; adapterTitle?: string; adapterDetail?: string } }).data;
      const list = Array.isArray(data?.databases) ? data.databases : [];
      setDatabases(list);
      setAdapterTitle(data?.adapterTitle || 'Managed database inventory');
      setAdapterDetail(data?.adapterDetail || '');
      setSelectedId((prev) => (prev && list.some((row) => row.id === prev) ? prev : list[0]?.id || null));
    } catch {
      setDatabases([]);
      setError('Managed database inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (databaseId: string) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await adminFetch('list-managed-db-inventory', { databaseId });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDetailRow(null);
        setDetailError(adminApiError(json, 'Database detail could not be loaded.'));
        showToast('error', adminApiError(json, 'Database detail could not be loaded.'));
        return;
      }
      const data = (json as { data?: { database?: AdminManagedDatabase; adapterTitle?: string; adapterDetail?: string } }).data;
      setDetailRow(data?.database || null);
      if (data?.adapterTitle) setAdapterTitle(data.adapterTitle);
      if (data?.adapterDetail) setAdapterDetail(data.adapterDetail);
    } catch {
      setDetailRow(null);
      setDetailError('Database detail could not be loaded.');
      showToast('error', 'Database detail could not be loaded.');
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

  useEffect(() => {
    setHost(selected?.connection.host || '');
    setPort(selected?.connection.port != null ? String(selected.connection.port) : '');
    setDatabaseName(selected?.connection.databaseName || '');
    setUsername(selected?.connection.username || '');
    setSecret('');
    setRecordError('');
  }, [selected?.id, selected?.connection.host, selected?.connection.port, selected?.connection.databaseName, selected?.connection.username]);

  const recordHost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId) return;
    setRecording(true);
    setRecordError('');
    try {
      const res = await adminFetch('record-managed-db-host', {
        databaseId: selectedId,
        host,
        port,
        database_name: databaseName,
        username,
        secret,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = adminApiError(json, 'Database host could not be recorded.');
        setRecordError(message);
        showToast('error', message);
        return;
      }
      setSecret('');
      showToast('success', 'Host and credentials recorded. Password is not returned.');
      await loadInventory();
      await loadDetail(selectedId);
    } catch {
      setRecordError('Database host could not be recorded.');
      showToast('error', 'Database host could not be recorded.');
    } finally {
      setRecording(false);
    }
  };

  const filtered = useMemo(() => {
    return databases.filter((row) => {
      if (status !== 'all' && row.status !== status) return false;
      return databaseMatchesQuery(row, query);
    });
  }, [databases, query, status]);
  const desk = useAutoDesk(filtered, 'databases', { source: databases, skip: ['status'] });

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>Managed database inventory</h1>
          <p>Staff view of customer databases. Empty means nothing is stored — passwords, PITR, and replicas are not invented.</p>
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
          { label: 'Databases', value: stats.databases },
          { label: 'Pending host', value: stats.pendingHost },
          { label: 'Host recorded', value: stats.hostRecorded },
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
            placeholder="Search database, owner email, tenant, engine, or plan…"
            aria-label="Search managed databases"
          />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px]">
          <option value="all">All statuses</option>
          {DATABASE_STATUSES.map((value) => (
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
          <p className="title">{error ? emptyCopy.title : databases.length > 0 ? 'No matching databases' : emptyCopy.title}</p>
          <p className="hint">{error ? emptyCopy.hint : databases.length > 0 ? 'Search or status filter hid every stored row.' : emptyCopy.hint}</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Database</th>
                  <th>Owner</th>
                  <th>Engine</th>
                  <th>Plan</th>
                  <th>Host</th>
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
                    <td className="text-[12px]">{row.engineLabel}</td>
                    <td className="text-[12px]">{row.plan}</td>
                    <td className="text-[12px]">{row.hostLabel}</td>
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
              <p className="text-[12px] text-text-muted-v4 py-8 text-center">Select a database for stored fields and connection metadata.</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="text-[13px] font-semibold flex items-center gap-1.5"><Database className="h-3.5 w-3.5" />{selected.name}</h2>
                  <p className="console-mono text-text-muted-v4 break-all">{selected.id}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-1">{selected.statusLabel} · {selected.hostLabel}</p>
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
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Engine</dt><dd>{selected.engineLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Plan</dt><dd>{selected.planId || selected.plan} · {selected.storageGb} GB stored</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Region</dt><dd>{selected.regionLabel}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Stored status</dt><dd>{selected.storedStatus}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Created</dt><dd>{formatWhen(selected.createdAt)}</dd></div>
                  <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Updated</dt><dd>{formatWhen(selected.updatedAt)}</dd></div>
                  {selected.maxConnections != null ? (
                    <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Max conn.</dt><dd>{selected.maxConnections}</dd></div>
                  ) : null}
                  {selected.externalRef ? (
                    <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Provider ref</dt><dd className="console-mono break-all">{selected.externalRef}</dd></div>
                  ) : null}
                  {selected.apiUrl ? (
                    <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">API URL</dt><dd className="console-mono break-all">{selected.apiUrl}</dd></div>
                  ) : null}
                </dl>
                <div className="border-t border-hairline pt-2 space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">Connection metadata</p>
                  <p className="text-[12px] text-text-muted-v4">{storedConnectionNote(selected.connection)}</p>
                  {selected.connection.published ? (
                    <dl className="space-y-1.5 text-[12px]">
                      <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Host</dt><dd className="console-mono break-all">{selected.connection.host}</dd></div>
                      <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Port</dt><dd className="console-mono">{selected.connection.port}</dd></div>
                      <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Database</dt><dd className="console-mono">{selected.connection.databaseName || 'Not stored'}</dd></div>
                      <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">Username</dt><dd className="console-mono">{selected.connection.username || 'Not stored'}</dd></div>
                      <div className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-text-muted-v4">String</dt><dd className="console-mono break-all">{selected.connection.connectionString || 'Not issued'}</dd></div>
                    </dl>
                  ) : (
                    <p className="text-[12px] text-text-muted-v4">Pending host assignment. This desk does not invent a host or password.</p>
                  )}
                </div>
                <form onSubmit={recordHost} className="border-t border-hairline pt-2 space-y-2">
                  <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 font-semibold">Record host</p>
                  <p className="text-[12px] text-text-muted-v4">
                    Store the real host after the instance exists. Leave the secret blank to keep the stored secret. The secret is never returned.
                  </p>
                  {recordError ? (
                    <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">{recordError}</div>
                  ) : null}
                  <label className="block text-[12px]">
                    Host
                    <input value={host} onChange={(e) => setHost(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-[12px]" autoComplete="off" />
                  </label>
                  <label className="block text-[12px]">
                    Port
                    <input value={port} onChange={(e) => setPort(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-[12px]" inputMode="numeric" />
                  </label>
                  <label className="block text-[12px]">
                    Database
                    <input value={databaseName} onChange={(e) => setDatabaseName(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-[12px]" autoComplete="off" />
                  </label>
                  <label className="block text-[12px]">
                    Username
                    <input value={username} onChange={(e) => setUsername(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-[12px]" autoComplete="off" />
                  </label>
                  <label className="block text-[12px]">
                    Connection secret
                    <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-[12px]" autoComplete="new-password" />
                  </label>
                  <button type="submit" disabled={recording} className="console-btn">
                    {recording ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Record host
                  </button>
                </form>
                <p className="text-[12px] text-text-muted-v4 border-t border-hairline pt-2">
                  {selected.queryRunnerAvailable
                    ? 'Customer desk can run read-only SELECT after credentials are recorded. This staff view does not execute SQL, publish PITR, or attach replicas. Passwords stay hidden.'
                    : 'Query runner is not attached until a PostgreSQL host and credentials are recorded. Customer SQL returns 501. This desk does not execute queries, publish PITR, or attach replicas.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
