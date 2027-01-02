'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { Field, LeafShell, LeafTable, Unsupported, areaClass, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, asRecord, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import { DATABASE_ENGINES, DATABASE_REGIONS, UNPUBLISHED_DATABASE_METERS } from '@/lib/managed-db/inventory';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY =
  'Request rows stay in this deployment inventory. A host is listed only after it is recorded. Connection secrets appear on detail only when the API returns them to the owner. Connections, storage used, and query latency publish only after a live PostgreSQL probe. CPU and IOPS stay unavailable.';

function connectionOf(row: Record<string, unknown> | null) {
  return row?.connection && typeof row.connection === 'object' ? asRecord(row.connection) : {};
}

function hostPublished(row: Record<string, unknown> | null) {
  const connection = connectionOf(row);
  return Boolean(connection.published) && Boolean(text(connection.host));
}

function listHostLabel(row: Record<string, unknown>) {
  return hostPublished(row) ? text(connectionOf(row).host) : 'Pending host assignment';
}

function returnedSecret(row: Record<string, unknown> | null): string | null {
  if (!row) return null;
  const connection = connectionOf(row);
  for (const value of [row.password, row.connectionSecret, row.connection_secret, connection.password, connection.secret]) {
    const next = text(value);
    if (next) return next;
  }
  return null;
}

function queryRunnerOf(row: Record<string, unknown> | null, fallback: Record<string, unknown>) {
  if (row?.queryRunner && typeof row.queryRunner === 'object') return asRecord(row.queryRunner);
  return fallback;
}

export function DatabaseLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/database', '/api/cloud/managed-db');
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });
  const payload = dataOf(state.payload);
  const databases = asList(payload.databases || payload.projects);
  const catalog = asRecord(payload.catalog);
  const plans = asList(catalog.plans);
  const backend = asRecord(payload.backend);
  const adapter = asRecord(backend.adapter || payload.adapter);
  const deskMeters = asRecord(backend.meters || payload.meters);
  const queryRunner = asRecord(payload.queryRunner);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [engine, setEngine] = useState<(typeof DATABASE_ENGINES)[number]>('postgres');
  const [planId, setPlanId] = useState('');
  const [region, setRegion] = useState('ap-south-1');
  const [sql, setSql] = useState('SELECT 1');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [rowCount, setRowCount] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      databases.filter((row) =>
        matchesQuery(`${text(row.name)} ${text(row.engine)} ${text(row.status)} ${text(row.statusLabel)}`, search),
      ),
    [databases, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const active = detail && selected && text(detail.id) === text(selected.id) ? detail : selected;
  const runner = queryRunnerOf(active, queryRunner);
  const providerConnected = Boolean(backend.configured || adapter.connected);
  const selectedMeters = asRecord(active?.meters);
  const meters = Object.keys(selectedMeters).length > 0 ? selectedMeters : deskMeters;

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const result = await getJson(`/api/cloud/managed-db?id=${encodeURIComponent(text(selected.id))}`);
      if (cancelled) return;
      if (!result.ok) {
        setDetail(null);
        setDetailError(result.error);
        return;
      }
      setDetailError(null);
      setDetail(asRecord(dataOf(result.json).database));
    })();
    return () => {
      cancelled = true;
    };
  }, [selected ? text(selected.id) : '', state.loading]);

  async function createDatabase(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!name.trim()) {
      state.setError('Enter a database name.');
      return;
    }
    state.setBusy(true);
    state.setError(null);
    const result = await sendJson(
      '/api/cloud/managed-db',
      'POST',
      withGatewayOptions(
        {
          action: 'create_database',
          name: name.trim(),
          engine,
          planId: planId || text(plans[0]?.id),
          region,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createDatabase(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    setName('');
    state.setNotice(`Request recorded for ${name.trim()}. Host details appear only after they are assigned.`);
    await state.load();
  }

  async function deleteDatabase(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    if (!tokens && !window.confirm(`Delete inventory record ${text(selected.name)}?`)) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/managed-db?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deleteDatabase(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    setSelectedId('');
    setDetail(null);
    state.setNotice('Database record deleted.');
    await state.load();
  }

  async function runQuery() {
    if (!selected) return;
    const available = Boolean(queryRunnerOf(active, queryRunner).available);
    if (!available) {
      setRows([]);
      setRowCount(null);
      setQueryError('Query runner is not attached. SQL from this desk is not executed.');
      return;
    }
    state.setBusy(true);
    setQueryError(null);
    const result = await sendJson('/api/cloud/managed-db', 'POST', {
      action: 'query',
      id: text(selected.id),
      sql,
    });
    state.setBusy(false);
    if (!result.ok) {
      setRows([]);
      setRowCount(null);
      setQueryError(result.error);
      return;
    }
    const next = dataOf(result.json);
    const nextRows = asList(next.rows);
    setRows(nextRows);
    setRowCount(text(next.rowCount, String(nextRows.length)));
  }

  const pendingCount = databases.filter((row) => !hostPublished(row)).length;
  const recordedCount = databases.filter((row) => hostPublished(row)).length;
  const secret = returnedSecret(active);

  return (
    <>
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Databases', value: databases.length },
        { label: 'Pending host', value: pendingCount, tone: pendingCount ? 'warn' : 'default' },
        { label: 'Host recorded', value: recordedCount, tone: recordedCount ? 'signal' : 'default' },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={providerConnected}
        provider={text(adapter.provider, 'Managed SQL provider')}
        detail={text(
          adapter.detail || backend.detail,
          'No live RDS or Cloud SQL adapter is attached. Request rows stay in this deployment inventory. Create and list still run.',
        )}
      />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {UNPUBLISHED_DATABASE_METERS.map((meter) => (
          <HonestMeter key={meter.id} label={meter.label} value={meters[meter.id] as string | number | null | undefined} />
        ))}
      </div>

      {!state.loading && state.error ? (
        <ConsoleEmpty title="Databases could not be loaded" hint={state.error} />
      ) : null}

      {!state.loading && !state.error ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter databases">
            <select
              className={inputClass}
              value={selected ? text(selected.id) : ''}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {filtered.map((row) => (
                <option key={text(row.id)} value={text(row.id)}>
                  {text(row.name)}
                </option>
              ))}
            </select>
          </ConsoleToolbar>

          {leaf === 'overview' || leaf === 'query' || leaf === 'settings' ? (
            <LeafTable
              columns={['Name', 'Engine', 'Plan', 'Status', 'Host']}
              rows={filtered.map((row) => ({
                id: text(row.id),
                cells: [
                  text(row.name),
                  text(row.engineLabel, text(row.engine)),
                  text(row.planId, text(row.plan)),
                  text(row.statusLabel, text(row.status, 'Pending host assignment')),
                  listHostLabel(row),
                ],
              }))}
              emptyTitle={databases.length === 0 ? 'No databases on this account' : 'No databases match this filter'}
              emptyHint="Empty stays empty. Request an instance after a managed database plan is on the account. A host is listed only after assignment."
            />
          ) : null}

          {leaf === 'overview' || leaf === 'settings' ? (
            <DatabaseDetail
              row={active}
              detailError={detailError}
              secret={secret}
              pending={!hostPublished(active)}
            />
          ) : null}

          {leaf === 'query' || leaf === 'overview' ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm text-text-secondary-v4">
                {text(runner.title, 'Query runner is not attached')}.{' '}
                {text(runner.detail, 'SQL from this desk is not executed until a PostgreSQL host and credentials are recorded.')}
              </p>
              <Field label="SQL">
                <textarea
                  className={areaClass}
                  value={sql}
                  readOnly={!runner.available}
                  onChange={(event) => setSql(event.target.value)}
                  placeholder={runner.available ? 'SELECT 1' : 'SQL console is unavailable until host and credentials are recorded'}
                />
              </Field>
              <ConsoleBtn variant="primary" disabled={!selected || state.busy || !runner.available} onClick={() => void runQuery()}>
                {runner.available ? 'Run read-only SELECT' : 'Query runner unattached'}
              </ConsoleBtn>
              {queryError ? <p className="text-sm text-bad">{queryError}</p> : null}
              {rowCount ? <p className="text-xs text-text-muted-v4">{rowCount} rows</p> : null}
              <LeafTable
                columns={rows[0] ? Object.keys(rows[0]) : ['Result']}
                rows={rows.map((row, index) => ({
                  id: String(index),
                  cells: (rows[0] ? Object.keys(rows[0]) : ['Result']).map((key) => text(row[key], '—')),
                }))}
                emptyTitle="No query result"
                emptyHint="Run a read-only query after a PostgreSQL host and credentials are recorded. Otherwise the API returns that the runner is unattached."
              />
            </div>
          ) : null}

          {leaf === 'metrics' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                {UNPUBLISHED_DATABASE_METERS.map((meter) => (
                  <HonestMeter
                    key={meter.id}
                    label={meter.label}
                    value={meters[meter.id] as string | number | null | undefined}
                  />
                ))}
              </div>
              <Unsupported
                title="CPU and IOPS stay unavailable"
                hint="A live PostgreSQL probe can publish connections, storage used, and query latency for a recorded host. CPU and IOPS are not readable from that probe. MySQL has no runner, so those meters stay unavailable."
              />
            </div>
          ) : null}

          {leaf === 'settings' || leaf === 'overview' ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-xs text-text-muted-v4">
                Create records a provisioning request. It does not start a live managed fleet. Host and login appear only after assignment.
              </p>
              <Field label="Name">
                <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="Engine">
                <select
                  className={inputClass}
                  value={engine}
                  onChange={(event) => setEngine(event.target.value as (typeof DATABASE_ENGINES)[number])}
                >
                  {DATABASE_ENGINES.map((item) => (
                    <option key={item} value={item}>
                      {item === 'mysql' ? 'MySQL 8' : 'PostgreSQL 17'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Plan">
                <select className={inputClass} value={planId} onChange={(event) => setPlanId(event.target.value)}>
                  <option value="">Choose a plan</option>
                  {plans.map((plan) => (
                    <option key={text(plan.id)} value={text(plan.id)}>
                      {text(plan.name, text(plan.id))}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Inventory region">
                <select className={inputClass} value={region} onChange={(event) => setRegion(event.target.value)}>
                  {DATABASE_REGIONS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createDatabase()}>
                  Request database
                </ConsoleBtn>
                {selected ? (
                  <ConsoleBtn variant="danger" disabled={state.busy} onClick={() => void deleteDatabase()}>
                    Delete record
                  </ConsoleBtn>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </LeafShell>
    {gateway.modal}
    </>
  );
}

function DatabaseDetail({
  row,
  detailError,
  secret,
  pending,
}: {
  row: Record<string, unknown> | null;
  detailError: string | null;
  secret: string | null;
  pending: boolean;
}) {
  if (!row) {
    return <ConsoleEmpty title="Select a database" hint="Choose an instance to review status and connection fields." />;
  }
  const connection = connectionOf(row);
  return (
    <div className="space-y-2 rounded border border-hairline p-3">
      <h3 className="text-sm font-semibold text-text-primary-v4">{text(row.name)}</h3>
      <p className="text-xs text-text-secondary-v4">
        {text(row.engineLabel, text(row.engine))} · {text(row.planId, text(row.plan))} · {text(row.regionLabel, text(row.region))} ·{' '}
        {text(row.statusLabel, text(row.status))}
      </p>
      {detailError ? <p className="text-sm text-bad">{detailError}</p> : null}
      {pending ? (
        <p className="text-xs text-text-secondary-v4">
          Pending host assignment. Host, port, login, and password stay unpublished until they are recorded.
        </p>
      ) : (
        <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-text-muted-v4">Host</dt>
            <dd className="font-mono text-text-primary-v4">{text(connection.host)}</dd>
          </div>
          <div>
            <dt className="text-text-muted-v4">Port</dt>
            <dd className="font-mono text-text-primary-v4">{text(connection.port, 'Not recorded')}</dd>
          </div>
          <div>
            <dt className="text-text-muted-v4">Database</dt>
            <dd className="font-mono text-text-primary-v4">{text(connection.databaseName, 'Not recorded')}</dd>
          </div>
          <div>
            <dt className="text-text-muted-v4">Username</dt>
            <dd className="font-mono text-text-primary-v4">{text(connection.username, 'Not recorded')}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-text-muted-v4">Password</dt>
            <dd className="text-text-secondary-v4">
              {secret || text(connection.passwordHint, 'Password is not returned by this desk.')}
            </dd>
          </div>
          {text(connection.connectionString) ? (
            <div className="sm:col-span-2">
              <dt className="text-text-muted-v4">URI</dt>
              <dd className="break-all font-mono text-text-primary-v4">{text(connection.connectionString)}</dd>
            </div>
          ) : null}
        </dl>
      )}
    </div>
  );
}
