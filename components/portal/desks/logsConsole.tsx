'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { useDeskSync } from '@/hooks/use-desk-sync';

type EventRow = {
  id?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

type Kind = 'logs' | 'traces' | 'dashboards';

type Spec = {
  kind: Kind;
  title: string;
  href: string;
  deskHref: string;
  noun: string;
  honesty: string;
  createName: string;
  fields: Array<{ key: string; label: string; placeholder?: string }>;
};

const SPECS: Record<Kind, Spec> = {
  logs: {
    kind: 'logs',
    title: 'Logs',
    href: '/portal/hub/observability/logs',
    deskHref: '/portal/desk/logs',
    noun: 'dataset',
    honesty: 'This desk stores log dataset records and catalog events. Live tail stays Unavailable unless an API returns log lines.',
    createName: 'Dataset name',
    fields: [
      { key: 'dataset', label: 'Dataset', placeholder: 'worker-requests' },
      { key: 'retention', label: 'Retention note', placeholder: '7d' },
    ],
  },
  traces: {
    kind: 'traces',
    title: 'Traces',
    href: '/portal/hub/observability/traces',
    deskHref: '/portal/desk/traces',
    noun: 'trace set',
    honesty: 'This desk stores trace-set records and catalog events. Duration stays blank until a writer stores it. Live tail stays Unavailable unless an API returns spans.',
    createName: 'Trace set name',
    fields: [
      { key: 'service', label: 'Service', placeholder: 'checkout' },
      { key: 'traceId', label: 'Trace id' },
      { key: 'statusNote', label: 'Status note', placeholder: 'recorded' },
    ],
  },
  dashboards: {
    kind: 'dashboards',
    title: 'Dashboards',
    href: '/portal/hub/observability/dashboards',
    deskHref: '/portal/desk/dashboards',
    noun: 'dashboard',
    honesty: 'Saved observability views for this account. Widget values stay empty until stored. Live tail stays Unavailable unless an API returns widget rows.',
    createName: 'Dashboard name',
    fields: [
      { key: 'widgets', label: 'Widgets', placeholder: 'requests,errors' },
      { key: 'layout', label: 'Layout notes', placeholder: 'two-column' },
      { key: 'refresh', label: 'Refresh note', placeholder: 'manual' },
    ],
  },
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function extractLiveTail(payload: unknown): Array<Record<string, unknown>> {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === 'object' ? root.data : root);
  for (const key of ['lines', 'tail', 'live_tail', 'spans', 'widgets']) {
    const value = data[key];
    if (Array.isArray(value) && value.length > 0) {
      return value.filter((row) => row && typeof row === 'object') as Array<Record<string, unknown>>;
    }
  }
  return [];
}

function meta(row: DeskRow, key: string): string {
  const value = row.metadata?.[key];
  return value == null || value === '' ? '' : String(value);
}

export function CatalogObsConsole({ kind, leaf = 'overview' }: { kind: Kind; leaf?: string }) {
  const spec = SPECS[kind];
  const service = catalogServiceById(kind);
  const deskLeaves = service ? leavesForService(service) : [];
  const known = deskLeaves.some((item) => item.id === leaf) || ['overview', 'query', 'alerts', 'settings', 'datasets', 'tail', 'traces', 'spans', 'dashboards', 'widgets'].includes(leaf);
  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [tail, setTail] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [createValues, setCreateValues] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const [listRes, recentRes] = await Promise.all([
      fetch(`/api/portal/catalog?kind=${encodeURIComponent(kind)}`, { cache: 'no-store' }),
      fetch(`/api/sync/recent?kind=${encodeURIComponent(kind)}&limit=50`, { cache: 'no-store' }),
    ]);
    const listJson = await listRes.json().catch(() => null);
    const recentJson = await recentRes.json().catch(() => null);
    if (!listRes.ok) {
      setRows([]);
      setEvents([]);
      setTail([]);
      setError(apiErrorMessage(listJson, `${spec.title} records could not be loaded.`));
      setLoading(false);
      return;
    }
    const nextRows = extractDeskRows(listJson);
    setRows(nextRows);
    setSelectedId((current) => (current && nextRows.some((row) => row.id === current) ? current : nextRows[0]?.id || ''));
    if (recentRes.ok) {
      setEvents(
        ((recentJson?.data?.events || []) as Array<EventRow & { kind?: string; channel?: string }>).filter(
          (row) => !row.kind || row.kind === kind,
        ),
      );
    } else {
      setEvents([]);
    }
    setError(recentRes.ok ? '' : apiErrorMessage(recentJson, 'Stored events could not be loaded.'));
    setLoading(false);
  }, [kind, spec.title]);

  const loadEventsFor = useCallback(async (id: string) => {
    if (!id) {
      setTail([]);
      return;
    }
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id, action: 'logs' }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      setTail([]);
      return;
    }
    const payload = json?.data || json;
    const stored = Array.isArray(payload?.events) ? (payload.events as EventRow[]) : [];
    if (stored.length) setEvents(stored);
    setTail(extractLiveTail(json));
  }, [kind]);

  const { live } = useDeskSync({ path: spec.deskHref, onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (selectedId) void loadEventsFor(selectedId);
  }, [loadEventsFor, selectedId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.name, row.status, row.environment, ...Object.values(row.metadata || {})]
        .some((value) => String(value || '').toLowerCase().includes(q)),
    );
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  async function createRecord() {
    if (!name.trim()) return;
    setBusy(true);
    const metadata: Record<string, string> = {};
    for (const field of spec.fields) {
      const value = (createValues[field.key] || '').trim();
      if (value) metadata[field.key] = value;
    }
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, name: name.trim(), environment: environment.trim() || null, metadata }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, `The ${spec.noun} was not saved.`));
      return;
    }
    setName('');
    setCreateValues({});
    await load({ silent: true });
  }

  async function saveQuery() {
    if (!selected || !query.trim()) return;
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id: selected.id, action: 'query', payload: { query: query.trim() } }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The query was not saved.'));
      return;
    }
    await load({ silent: true });
    await loadEventsFor(selected.id);
  }

  async function saveSetting(key: string, value: string) {
    if (!selected) return;
    setBusy(true);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id: selected.id, action: 'settings', payload: { key, value } }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The setting was not saved.'));
      return;
    }
    await load({ silent: true });
  }

  async function toggleSelected() {
    if (!selected) return;
    setBusy(true);
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id: selected.id, action }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, `The ${spec.noun} status was not saved.`));
      return;
    }
    await load({ silent: true });
  }

  async function removeSelected() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, `The ${spec.noun} was not deleted.`));
      return;
    }
    setSelectedId('');
    await load({ silent: true });
  }

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint={`That sub-page is not on the ${spec.title} desk.`} />;
  }

  const storedQuery = selected ? meta(selected, 'lastQuery') || meta(selected, 'query') : '';
  const filteredEvents = events.filter((row) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [row.action, row.outcome, row.detail].some((value) => String(value || '').toLowerCase().includes(q));
  });

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={spec.title}
        description={spec.honesty}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/observability', label: 'Observability' },
          { label: spec.title },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider={`${spec.title} collector`}
        detail="No live collector is attached to this catalog desk. Stored rows still load from the in-process catalog."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label={spec.noun} value={loading ? null : rows.length} />
        <HonestMeter label="Stored events" value={loading ? null : events.length} />
        <HonestMeter label="Live tail" value={tail.length ? tail.length : null} unavailable="Unavailable" />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleTabs
        items={(deskLeaves.length ? deskLeaves : [
          { id: 'overview', label: 'Overview', href: spec.deskHref },
          { id: 'query', label: 'Query', href: `${spec.deskHref}/query` },
          { id: 'alerts', label: 'Alerts', href: `${spec.deskHref}/alerts` },
          { id: 'settings', label: 'Settings', href: `${spec.deskHref}/settings` },
        ]).map((item) => ({ href: item.href, label: item.label, active: leaf === item.id }))}
      />
      <p className="text-xs text-text-muted-v4">
        Catalog desk:{' '}
        <Link href={spec.deskHref} className="text-signal">
          {spec.deskHref}
        </Link>
        {' · '}
        <Link href="/portal/hub/observability" className="text-signal">
          Observability overview
        </Link>
      </p>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading stored {spec.title.toLowerCase()} rows…</p> : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Filter ${spec.noun}s and events`} />

      {leaf === 'overview' || leaf === 'query' || leaf === 'datasets' || leaf === 'traces' || leaf === 'dashboards' ? (
        <section className="space-y-3">
          <div className="grid gap-2 md:grid-cols-[1fr_8rem_auto]">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={spec.createName}
              className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            />
            <input
              value={environment}
              onChange={(event) => setEnvironment(event.target.value)}
              placeholder="environment"
              className="h-8 rounded border border-hairline bg-background px-2 text-sm"
            />
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void createRecord()}>
              Record {spec.noun}
            </ConsoleBtn>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {spec.fields.map((field) => (
              <input
                key={field.key}
                value={createValues[field.key] || ''}
                onChange={(event) => setCreateValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
                placeholder={field.placeholder || field.label}
                className="h-8 rounded border border-hairline bg-background px-2 text-sm"
                aria-label={field.label}
              />
            ))}
          </div>
        </section>
      ) : null}

      {leaf === 'query' || leaf === 'spans' ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveQuery();
          }}
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={storedQuery || 'Saved query text'}
            className="h-8 min-w-[16rem] flex-1 rounded border border-hairline bg-background px-2 text-sm"
          />
          <ConsoleBtn variant="primary" type="submit" disabled={busy || !selected}>
            Save query
          </ConsoleBtn>
        </form>
      ) : null}

      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title={`No ${spec.noun} rows`} hint="Empty stays empty until this desk stores a record." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,16rem)_1fr]">
          <ul className="divide-y divide-hairline rounded border border-hairline">
            {filtered.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full px-3 py-2 text-left text-sm ${selected?.id === row.id ? 'bg-muted/40' : ''}`}
                >
                  <p className="font-medium">{row.name}</p>
                  <p className="text-[11px] text-text-muted-v4">
                    {row.status} {row.environment ? `· ${row.environment}` : ''}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <section className="space-y-3 rounded border border-hairline p-3 text-sm">
            {selected ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{selected.name}</h2>
                    <p className="text-xs text-text-muted-v4">
                      {selected.status}
                      {selected.updated_at ? ` · ${selected.updated_at}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn disabled={busy} onClick={() => void toggleSelected()}>
                      {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" disabled={busy} onClick={() => void removeSelected()}>
                      Delete
                    </ConsoleBtn>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {spec.fields.map((field) => (
                    <HonestMeter key={field.key} label={field.label} value={meta(selected, field.key) || null} />
                  ))}
                  <HonestMeter label="Last query" value={storedQuery || null} />
                </div>
                {leaf === 'settings' || leaf === 'widgets' ? (
                  <div className="space-y-2">
                    {spec.fields.map((field) => (
                      <form
                        key={field.key}
                        className="flex flex-wrap gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = event.currentTarget;
                          const value = String(new FormData(form).get('value') || '');
                          void saveSetting(field.key, value);
                        }}
                      >
                        <input
                          name="value"
                          defaultValue={meta(selected, field.key)}
                          placeholder={field.label}
                          className="h-8 flex-1 rounded border border-hairline bg-background px-2 text-sm"
                        />
                        <ConsoleBtn type="submit" disabled={busy}>
                          Save {field.label}
                        </ConsoleBtn>
                      </form>
                    ))}
                  </div>
                ) : null}
                {leaf === 'alerts' ? (
                  <div className="space-y-2">
                    <p className="text-xs text-text-secondary-v4">
                      Alert match text is stored on this record. Delivery stays on{' '}
                      <Link href="/portal/notifications" className="text-signal">
                        notifications
                      </Link>
                      .
                      {meta(selected, 'alertMatch') ? ` Stored match: ${meta(selected, 'alertMatch')}` : ' No alert match is stored yet.'}
                    </p>
                    <form
                      className="flex flex-wrap gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const value = String(new FormData(event.currentTarget).get('value') || '');
                        void saveSetting('alertMatch', value);
                      }}
                    >
                      <input
                        name="value"
                        defaultValue={meta(selected, 'alertMatch')}
                        placeholder="status:error"
                        className="h-8 flex-1 rounded border border-hairline bg-background px-2 text-sm"
                      />
                      <ConsoleBtn type="submit" disabled={busy}>
                        Save alert
                      </ConsoleBtn>
                    </form>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-text-muted-v4">Select a {spec.noun}.</p>
            )}
          </section>
        </div>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Stored events</h2>
        {filteredEvents.length === 0 ? (
          <ConsoleEmpty title="No stored events" hint="Empty stays empty until this desk writes a catalog event." />
        ) : (
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Outcome</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((row, index) => (
                  <tr key={row.id || String(index)}>
                    <td className="whitespace-nowrap">{row.created_at || '—'}</td>
                    <td>{row.action || 'event'}</td>
                    <td>{row.outcome || '—'}</td>
                    <td>{row.detail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Live tail</h2>
        {tail.length === 0 ? (
          <ConsoleEmpty
            title="Live tail Unavailable"
            hint="No API on this desk returned log lines, spans, or widget rows. Stored catalog events above are the only recorded activity."
          />
        ) : (
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded border border-hairline p-3 text-xs">{JSON.stringify(tail, null, 2)}</pre>
        )}
      </section>
    </div>
  );
}

export function LogsConsole({ leaf = 'overview' }: { leaf?: string }) {
  return <CatalogObsConsole kind="logs" leaf={leaf} />;
}

export default LogsConsole;
