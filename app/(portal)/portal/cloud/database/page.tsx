'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Copy, Database, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import {
  DATABASE_ENGINES,
  DATABASE_REGIONS,
  UNPUBLISHED_DATABASE_METERS,
  catalogPlans,
} from '@/lib/managed-db/inventory';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { deskCommsById } from '@/lib/portal/desk-comms';

const DESK_WORKFLOW_ID = 'managed-sql';

const DESK_PATH = '/portal/cloud/database';
const DESK_PLAN = deskCommsById('managed-sql');
const DESK_HONESTY =
  'Request rows stay in this deployment inventory. A host is listed only after it is recorded. Connection secrets appear on detail only when the API returns them to the owner. Connections, storage used, and query latency publish only after a live PostgreSQL probe. CPU and IOPS stay unavailable. Empty stays empty.';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  storageGb: number;
  monthlyPaise: number;
};

type Connection = {
  published: boolean;
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  passwordPublished?: boolean;
  password?: string | null;
  passwordHint: string;
  connectionString: string | null;
  secret?: string | null;
};

type ManagedDatabase = {
  id: string;
  name: string;
  engine: string;
  engineLabel: string;
  version: string;
  plan: string;
  planId: string;
  storageGb: number;
  status: string;
  statusLabel: string;
  region: string;
  regionLabel: string;
  createdAt: string;
  connection: Connection;
  queryRunner?: { available?: boolean; title?: string; detail?: string };
  meters?: Record<string, string | number | null>;
  credentialsPresent?: boolean;
  password?: string | null;
  connectionSecret?: string | null;
  connection_secret?: string | null;
};

type PendingMutation =
  | { action: 'create_database'; name: string; engine: string; planId: string; region: string; intentId: string }
  | { action: 'delete_database'; id: string; intentId: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; checkout?: string };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

function returnedSecret(row: ManagedDatabase | null): string | null {
  if (!row) return null;
  for (const value of [
    row.password,
    row.connectionSecret,
    row.connection_secret,
    row.connection?.password,
    row.connection?.secret,
  ]) {
    const next = String(value || '').trim();
    if (next) return next;
  }
  return null;
}

function listHostLabel(row: ManagedDatabase) {
  return row.connection?.published && row.connection.host ? row.connection.host : 'Pending host assignment';
}

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

export default function DatabaseManagementPage() {
  const [databases, setDatabases] = useState<ManagedDatabase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('Managed database inventory');
  const [backendDetail, setBackendDetail] = useState('');
  const [providerConnected, setProviderConnected] = useState(false);
  const [providerName, setProviderName] = useState('Managed SQL provider');
  const [meters, setMeters] = useState<Record<string, string | number | null>>({});
  const [queryTitle, setQueryTitle] = useState('Query runner is not attached');
  const [queryDetail, setQueryDetail] = useState('');
  const [queryAvailable, setQueryAvailable] = useState(false);
  const [querySql, setQuerySql] = useState('SELECT 1');
  const [queryRows, setQueryRows] = useState<Record<string, unknown>[]>([]);
  const [plans, setPlans] = useState<CatalogPlan[]>(() => catalogPlans());
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEngine, setNewEngine] = useState<(typeof DATABASE_ENGINES)[number]>('postgres');
  const [newPlanId, setNewPlanId] = useState('db-starter');
  const [newRegion, setNewRegion] = useState('ap-south-1');
  const [formError, setFormError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = databases.find((row) => row.id === selectedId) || null;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const shownMeters =
    selected?.meters && typeof selected.meters === 'object' ? selected.meters : meters;

  const loadDesk = useCallback(async (keepId?: string | null, silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await fetch(DESK_PLAN?.api.list || '/api/cloud/managed-db', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDatabases([]);
        setSelectedId(null);
        setError(apiError(json, 'Databases could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.databases) ? data.databases : Array.isArray(data.projects) ? data.projects : [];
      setDatabases(list);
      setBackendTitle(data.backend?.title || 'Managed database inventory');
      setBackendDetail(data.backend?.detail || data.backend?.adapter?.detail || '');
      setProviderConnected(Boolean(data.backend?.configured || data.backend?.adapter?.connected));
      setProviderName(data.backend?.adapter?.provider || 'Managed SQL provider');
      setMeters(data.backend?.meters && typeof data.backend.meters === 'object' ? data.backend.meters : {});
      setQueryTitle(data.queryRunner?.title || 'Query runner is not attached');
      setQueryDetail(data.queryRunner?.detail || '');
      setQueryAvailable(Boolean(data.queryRunner?.available));
      const catalogPlans = Array.isArray(data.catalog?.plans) ? data.catalog.plans : [];
      setPlans(catalogPlans);
      if (catalogPlans[0]?.id) {
        setNewPlanId((prev) => (catalogPlans.some((plan: CatalogPlan) => plan.id === prev) ? prev : catalogPlans[0].id));
      }
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: ManagedDatabase) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setDatabases([]);
      setSelectedId(null);
      setError('Databases could not be loaded.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`${DESK_PLAN?.api.list || '/api/cloud/managed-db'}?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Database detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.database) {
        setDatabases((prev) =>
          prev.map((row) =>
            row.id === data.database.id
              ? { ...row, ...data.database, queryRunner: data.database.queryRunner || row.queryRunner }
              : row,
          ),
        );
        if (data.database.meters && typeof data.database.meters === 'object') {
          setMeters(data.database.meters);
        } else if (data.backend?.meters && typeof data.backend.meters === 'object') {
          setMeters(data.backend.meters);
        }
      }
    } catch {
      setError('Database detail could not be loaded.');
    }
  }, []);

  const { live } = useDeskSync({
    path: DESK_PATH,
    onRemoteChange: () => {
      void (async () => {
        await loadDesk(selectedIdRef.current, true);
        if (selectedIdRef.current) await loadDetail(selectedIdRef.current);
      })();
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) return;
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return databases;
    return databases.filter((row) =>
      [row.name, row.engineLabel, row.planId, row.statusLabel, row.regionLabel].some((value) =>
        String(value).toLowerCase().includes(q),
      ),
    );
  }, [databases, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(DESK_PLAN?.api.action || '/api/cloud/managed-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a managed database plan before requesting an instance.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The database request was not completed.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The database request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createDatabase = async (payload: { name: string; engine: string; planId: string; region: string }, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'create_database', ...payload }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'create_database', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowCreate(false);
    setNewName('');
    setFormError('');
    setNotice(`Request recorded for ${payload.name}. Host details appear only after they are assigned.`);
    await loadDesk((result as { database?: ManagedDatabase }).database?.id);
  };

  const deleteDatabase = async (id: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete_database', id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete_database', id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('Database record deleted.');
    await loadDesk(null);
  };

  const runQueryNotice = async () => {
    if (!selected?.queryRunner?.available) {
      setQueryRows([]);
      setNotice('Query runner is not attached until a host is recorded. SQL from this desk is not executed.');
      return;
    }
    setBusy(true);
    setQueryRows([]);
    try {
      const res = await fetch(DESK_PLAN?.api.action || '/api/cloud/managed-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'query', id: selected?.id, sql: querySql }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(apiError(json, 'Query runner is not attached. SQL from this desk is not executed.'));
        return;
      }
      const payload = (json.data || json) as { rows?: Record<string, unknown>[]; rowCount?: number };
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      setQueryRows(rows);
      setNotice(`Read-only SELECT returned ${payload.rowCount ?? rows.length} row(s).`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Managed databases"
        description={`${DESK_HONESTY} Host and connection fields appear only after they are recorded.`}
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Managed databases' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
              <Plus className="h-3.5 w-3.5" /> Request database
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="database" resource={selected?.name} />

      <ProviderStatusBanner
        connected={providerConnected}
        provider={providerName}
        detail={backendDetail || DESK_HONESTY}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <ConsoleStatStrip
        items={[
          { label: 'Instances', value: databases.length },
          { label: 'Pending host', value: databases.filter((row) => !row.connection?.published).length, tone: 'warn' },
          { label: 'Host recorded', value: databases.filter((row) => row.connection?.published).length, tone: 'signal' },
          { label: 'Query runner', value: queryAvailable || databases.some((row) => row.queryRunner?.available) ? 'Read-only SELECT' : 'Absent' },
          { label: 'Live sync', value: live ? 'Connected' : 'Reconnecting', tone: live ? 'signal' : 'warn' },
        ]}
      />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {UNPUBLISHED_DATABASE_METERS.map((meter) => (
          <HonestMeter key={meter.id} label={meter.label} value={shownMeters[meter.id]} />
        ))}
      </div>

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backendDetail || DESK_HONESTY}
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter databases" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading databases
            </div>
          ) : error ? (
            <ConsoleEmpty title="Databases could not be loaded" hint={error} />
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={databases.length === 0 ? 'No databases on this account' : 'No databases match this filter'}
              hint="Empty stays empty. Request an instance after a managed database plan is on the account. A host is listed only after assignment."
              action={
                databases.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Request database
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === row.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{row.name}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-0.5">
                    {row.engineLabel} · {row.planId} · {row.statusLabel}
                  </p>
                  <p className="text-[11px] text-text-secondary-v4 mt-0.5">{listHostLabel(row)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a database" hint="Choose an instance to review status, region, and connection fields." />
          ) : (
            <>
              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-signal" />
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                    </div>
                    <p className="text-[11px] text-text-muted-v4 mt-1">
                      {selected.engineLabel} · {selected.planId} · {selected.storageGb} GB catalog size · {selected.regionLabel}
                    </p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">{selected.statusLabel}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                    </ConsoleBtn>
                    <ConsoleBtn
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete inventory record ${selected.name}?`)) {
                          void deleteDatabase(selected.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete record
                    </ConsoleBtn>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                <h3 className="text-xs font-semibold text-text-primary-v4">Connection</h3>
                {selected.connection?.published ? (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-text-muted-v4">Host</dt>
                      <dd className="font-mono text-text-primary-v4">{selected.connection.host}</dd>
                    </div>
                    <div>
                      <dt className="text-text-muted-v4">Port</dt>
                      <dd className="font-mono text-text-primary-v4">{selected.connection.port}</dd>
                    </div>
                    <div>
                      <dt className="text-text-muted-v4">Database</dt>
                      <dd className="font-mono text-text-primary-v4">{selected.connection.databaseName || 'Not recorded'}</dd>
                    </div>
                    <div>
                      <dt className="text-text-muted-v4">Username</dt>
                      <dd className="font-mono text-text-primary-v4">{selected.connection.username || 'Not recorded'}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-text-muted-v4">Password</dt>
                      <dd className="text-text-secondary-v4">
                        {returnedSecret(selected) || selected.connection.passwordHint || 'Password is not returned by this desk.'}
                      </dd>
                    </div>
                    {selected.connection.connectionString ? (
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                        <code className="text-[11px] break-all text-text-primary-v4">{selected.connection.connectionString}</code>
                        <ConsoleBtn onClick={() => void copyText('conn', selected.connection.connectionString || '')}>
                          <Copy className="h-3.5 w-3.5" /> {copied === 'conn' ? 'Copied' : 'Copy URI'}
                        </ConsoleBtn>
                      </div>
                    ) : null}
                  </dl>
                ) : (
                  <p className="text-xs text-text-secondary-v4">
                    Pending host assignment. Host, port, and login are not recorded yet. Credentials are not generated on this screen.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                <h3 className="text-xs font-semibold text-text-primary-v4">
                  {selected.queryRunner?.title || queryTitle}
                </h3>
                <p className="text-[11px] text-text-secondary-v4 leading-relaxed">
                  {selected.queryRunner?.detail || queryDetail || 'SQL from this desk is not executed until a PostgreSQL host and credentials are recorded. Backups, replicas, and query timings are not published.'}
                </p>
                <textarea
                  readOnly={!selected.queryRunner?.available}
                  value={selected.queryRunner?.available ? querySql : ''}
                  onChange={(event) => setQuerySql(event.target.value)}
                  placeholder={selected.queryRunner?.available ? 'SELECT 1' : 'SQL console is unavailable until host and credentials are recorded'}
                  className="w-full min-h-[88px] rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-muted-v4"
                />
                <ConsoleBtn onClick={() => void runQueryNotice()} disabled={busy || !selected.id || !selected.queryRunner?.available}>
                  {selected.queryRunner?.available ? 'Run read-only SELECT' : 'Query runner unattached'}
                </ConsoleBtn>
                {queryRows.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-hairline">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-hairline text-text-muted-v4">
                        <tr>
                          {Object.keys(queryRows[0]).map((column) => (
                            <th key={column} className="px-3 py-2 font-medium">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {queryRows.slice(0, 20).map((row, index) => (
                          <tr key={index} className="border-b border-hairline last:border-0">
                            {Object.keys(queryRows[0]).map((column) => (
                              <td key={`${index}-${column}`} className="px-3 py-2 font-mono text-text-primary-v4">
                                {row[column] == null ? '—' : String(row[column])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!newName.trim()) {
                setFormError('Enter a database name.');
                return;
              }
              void createDatabase({
                name: newName.trim(),
                engine: newEngine,
                planId: newPlanId,
                region: newRegion,
              });
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">Request a database</h3>
            <p className="text-[11px] text-text-muted-v4">
              This records a provisioning request. It does not start a live managed fleet. Plan size comes from the catalog.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Name
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="orders-db"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Engine
              <select
                value={newEngine}
                onChange={(event) => setNewEngine(event.target.value as (typeof DATABASE_ENGINES)[number])}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                {DATABASE_ENGINES.map((engine) => (
                  <option key={engine} value={engine}>
                    {engine === 'mysql' ? 'MySQL 8' : 'PostgreSQL 17'}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Plan
              <select
                value={newPlanId}
                onChange={(event) => setNewPlanId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                {plans.map(
                  (plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} · {plan.storageGb} GB · {formatInr(plan.monthlyPaise)}/mo
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Inventory region
              <select
                value={newRegion}
                onChange={(event) => setNewRegion(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                {DATABASE_REGIONS.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[11px] text-text-muted-v4">
              Need a plan first?{' '}
              <Link href="/vaulthost/pricing?category=managed_db" className="text-signal">
                View managed database plans
              </Link>
              . Support: {CONTACT.email.support}.
            </p>
            <div className="flex justify-end gap-2">
              <ConsoleBtn type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Requesting…' : 'Request'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {gatewayOpen && gatewayResult ? (
        <ActionConfirmationModal
          isOpen={gatewayOpen}
          result={gatewayResult}
          onClose={() => setGatewayOpen(false)}
          onConfirmTier1={async (token) => {
            if (pending?.action === 'create_database') {
              await createDatabase(pending, token, pending.intentId);
            }
            if (pending?.action === 'delete_database') {
              await deleteDatabase(pending.id, token, pending.intentId);
            }
            setGatewayOpen(false);
          }}
          onVerifyTier2={async () => undefined}
        />
      ) : null}
    </div>
  );
}
