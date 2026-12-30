'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, Unsupported, inputClass, areaClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Request rows are stored here. The query runner stays unattached until a host is recorded.';

export function DatabaseLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/database', '/api/cloud/managed-db');
  const payload = dataOf(state.payload);
  const databases = asList(payload.databases || payload.projects);
  const catalog = payload.catalog && typeof payload.catalog === 'object' ? (payload.catalog as Record<string, unknown>) : {};
  const plans = asList(catalog.plans);
  const queryRunner = payload.queryRunner && typeof payload.queryRunner === 'object' ? (payload.queryRunner as Record<string, unknown>) : {};
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [engine, setEngine] = useState('postgres');
  const [planId, setPlanId] = useState('');
  const [sql, setSql] = useState('select 1');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [rowCount, setRowCount] = useState<string | null>(null);

  const filtered = useMemo(
    () => databases.filter((row) => matchesQuery(`${text(row.name)} ${text(row.engine)} ${text(row.status)}`, search)),
    [databases, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  async function createDatabase() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/managed-db', 'POST', {
      action: 'create_database',
      name: name.trim(),
      engine,
      planId: planId || text(plans[0]?.id),
    });
    state.setBusy(false);
    if (!result.ok) state.setError(result.error);
    await state.load();
  }

  async function runQuery() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/managed-db', 'POST', {
      action: 'query',
      id: text(selected.id),
      sql,
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      setRows([]);
      setRowCount(null);
      return;
    }
    const next = dataOf(result.json);
    setRows(asList(next.rows));
    setRowCount(text(next.rowCount, String(asList(next.rows).length)));
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[{ label: 'Databases', value: databases.length }]}
      onRefresh={() => void state.load()}
    >
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter databases">
        <select className={inputClass} value={selected ? text(selected.id) : ''} onChange={(event) => setSelectedId(event.target.value)}>
          {filtered.map((row) => (
            <option key={text(row.id)} value={text(row.id)}>
              {text(row.name)}
            </option>
          ))}
        </select>
      </ConsoleToolbar>

      {leaf === 'query' || leaf === 'overview' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            Query runner: {queryRunner.available ? 'attached for recorded PostgreSQL hosts' : text(queryRunner.detail, 'unattached until a host is recorded')}.
            Read-only SQL only.
          </p>
          <Field label="SQL">
            <textarea className={areaClass} value={sql} onChange={(event) => setSql(event.target.value)} />
          </Field>
          <ConsoleBtn variant="primary" disabled={!selected || state.busy} onClick={() => void runQuery()}>
            Run query
          </ConsoleBtn>
          {rowCount ? <p className="text-xs text-text-muted-v4">{rowCount} rows</p> : null}
          <LeafTable
            columns={rows[0] ? Object.keys(rows[0]) : ['Result']}
            rows={rows.map((row, index) => ({
              id: String(index),
              cells: (rows[0] ? Object.keys(rows[0]) : ['Result']).map((key) => text(row[key], '—')),
            }))}
            emptyTitle="No query result"
            emptyHint="Run a read-only query after a host and credentials are recorded. Otherwise the API returns that the runner is unattached."
          />
        </div>
      ) : null}

      {leaf === 'metrics' ? (
        <Unsupported
          title="Database meters are not published"
          hint="The managed SQL API stores request rows and recorded hosts. CPU, connections, and storage meters stay unpublished."
        />
      ) : null}

      {leaf === 'settings' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Name', 'Engine', 'Plan', 'Host', 'Status']}
            rows={filtered.map((row) => {
              const connection = row.connection && typeof row.connection === 'object' ? (row.connection as Record<string, unknown>) : {};
              return {
                id: text(row.id),
                cells: [text(row.name), text(row.engineLabel, text(row.engine)), text(row.plan), text(connection.host, '—'), text(row.statusLabel, text(row.status))],
              };
            })}
            emptyTitle="No managed databases"
            emptyHint="Create a database request row. Provisioning stays pending until a host is recorded."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Engine">
              <select className={inputClass} value={engine} onChange={(event) => setEngine(event.target.value)}>
                <option value="postgres">PostgreSQL</option>
                <option value="mysql">MySQL</option>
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
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createDatabase()}>
                Create database
              </ConsoleBtn>
              {selected ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() =>
                    void sendJson(`/api/cloud/managed-db?id=${encodeURIComponent(text(selected.id))}`, 'DELETE').then(() => state.load())
                  }
                >
                  Delete
                </ConsoleBtn>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
