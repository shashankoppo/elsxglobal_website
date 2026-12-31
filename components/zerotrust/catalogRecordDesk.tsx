'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';

export type RecordRow = {
  id: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
};

export type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

export type FindingRow = { source?: string; name?: string; matcher?: string; snippet?: string };

export type DeskField = {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'select' | 'number' | 'textarea';
  options?: string[];
};

export type CatalogDeskSpec = {
  kind: string;
  title: string;
  href: string;
  honesty: string;
  provider: string;
  createLabel: string;
  emptyTitle: string;
  emptyHint: string;
  leaves: Array<{ id: string; label: string }>;
  fields: DeskField[];
  meters: Array<{ label: string; from: 'count' | 'stored' | 'healthy' | 'unavailable'; key?: string }>;
  probe?: boolean;
  probeLabel?: string;
  scan?: boolean;
  scanLabel?: string;
  inspect?: boolean;
  inspectLabel?: string;
  unavailable?: string[];
};

const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

const NETWORK_PROBE_KINDS = new Set(['load-balancing', 'spectrum', 'wan', 'network-routes', 'dex']);

function deskApiPath(kind: string): string {
  return NETWORK_PROBE_KINDS.has(kind) ? '/api/portal/network-desk' : '/api/portal/zt-network-desk';
}

function text(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const next = String(value).trim();
  return next || fallback;
}

function meta(row: RecordRow, key: string): string {
  return text(row.metadata?.[key]);
}

function storedNumber(rows: RecordRow[], key: string): string | null {
  const values = rows
    .map((row) => row.metadata?.[key])
    .filter((value) => value !== undefined && value !== null && String(value).trim() !== '');
  if (!values.length) return null;
  const nums = values.map((value) => Number(value)).filter((value) => Number.isFinite(value));
  if (nums.length === values.length) return String(nums.reduce((sum, value) => sum + value, 0));
  return String(values.length);
}

function asRows(payload: unknown): RecordRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  const list = Array.isArray(data.resources) ? data.resources : [];
  return list
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        id: String(row.id || ''),
        name: String(row.name || ''),
        status: String(row.status || 'recorded'),
        environment: row.environment ? String(row.environment) : null,
        metadata: row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {},
      };
    })
    .filter((row) => row.id);
}

function parseFindings(row: RecordRow | null): FindingRow[] {
  if (!row) return [];
  const raw = row.metadata?.lastFindings;
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object') as FindingRow[];
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed.filter((item) => item && typeof item === 'object') as FindingRow[]) : [];
  } catch {
    return [];
  }
}

export function CatalogRecordDesk({ spec, leaf = 'overview' }: { spec: CatalogDeskSpec; leaf?: string }) {
  const known = spec.leaves.some((item) => item.id === leaf) || leaf === 'overview';
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [adapter, setAdapter] = useState<'catalog' | 'in-process'>('catalog');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [createName, setCreateName] = useState('');
  const [createValues, setCreateValues] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState('');
  const [inspectTarget, setInspectTarget] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const catalog = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(spec.kind)}`, { cache: 'no-store' });
      const catalogJson = await catalog.json().catch(() => null);
      if (catalog.ok) {
        setAdapter('catalog');
        const desk = await fetch(`${deskApiPath(spec.kind)}?kind=${encodeURIComponent(spec.kind)}`, { cache: 'no-store' });
        const deskJson = await desk.json().catch(() => null);
        const data = deskJson?.data || {};
        const deskRows = desk.ok ? asRows(deskJson) : [];
        setRows(deskRows.length ? deskRows : asRows(catalogJson));
        setEvents(Array.isArray(data.events) ? data.events : []);
        setLoading(false);
        return;
      }
      const fallback = await fetch(`${deskApiPath(spec.kind)}?kind=${encodeURIComponent(spec.kind)}`, { cache: 'no-store' });
      const fallbackJson = await fallback.json().catch(() => null);
      if (!fallback.ok) {
        setError(apiErrorMessage(fallbackJson, apiErrorMessage(catalogJson, 'This desk could not be loaded.')));
        setLoading(false);
        return;
      }
      const data = fallbackJson?.data || {};
      setAdapter(data.adapter === 'catalog' ? 'catalog' : 'in-process');
      setRows(asRows(fallbackJson));
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch {
      setError('This desk could not be loaded. Check the connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [spec.kind]);

  const { live } = useDeskSync({ path: spec.href, onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${Object.values(row.metadata).join(' ')}`.toLowerCase().includes(q));
  }, [rows, search]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const findings = parseFindings(selected);

  useEffect(() => {
    if (!selected) {
      setValues({});
      return;
    }
    const next: Record<string, string> = {};
    for (const field of spec.fields) next[field.key] = meta(selected, field.key);
    setValues(next);
    setInspectTarget((prev) => prev || meta(selected, 'lastInspectTarget') || meta(selected, 'match'));
  }, [selected, spec.fields]);

  async function writeCatalog(body: Record<string, unknown>) {
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  }

  async function writeFallback(body: Record<string, unknown>) {
    const res = await fetch(deskApiPath(spec.kind), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: spec.kind, ...body }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, json };
  }

  async function createRecord() {
    setBusy(true);
    setError('');
    setNotice('');
    const metadata: Record<string, string> = {};
    for (const field of spec.fields) metadata[field.key] = (createValues[field.key] || '').trim();
    const created = await writeCatalog({ kind: spec.kind, name: createName.trim(), metadata });
    if (!created.ok) {
      const fallback = created.status >= 500 ? await writeFallback({ action: 'create', name: createName.trim(), metadata }) : null;
      if (!fallback?.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback?.json || created.json, 'The record was not saved.'));
        return;
      }
      setAdapter('in-process');
    }
    setNotice('Record saved.');
    setCreateName('');
    setCreateValues({});
    setBusy(false);
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    setError('');
    const metadata: Record<string, string> = {};
    for (const field of spec.fields) metadata[field.key] = (values[field.key] || '').trim();
    if (adapter === 'catalog') {
      let failed = false;
      for (const [key, value] of Object.entries(metadata)) {
        const saved = await writeCatalog({ kind: spec.kind, id: selected.id, action: 'settings', payload: { key, value } });
        if (!saved.ok) {
          failed = true;
          setError(apiErrorMessage(saved.json, 'The record was not updated.'));
          break;
        }
      }
      if (failed) {
        setBusy(false);
        await load();
        return;
      }
    } else {
      const saved = await writeFallback({ action: 'save', id: selected.id, metadata });
      if (!saved.ok) {
        setBusy(false);
        setError(apiErrorMessage(saved.json, 'The record was not updated.'));
        return;
      }
    }
    setNotice('Record updated.');
    setBusy(false);
    await load();
  }

  async function runAction(action: string) {
    if (!selected) return;
    setBusy(true);
    setError('');
    if (action === 'probe' || action === 'run_test') {
      const probed = await writeFallback({ action: 'probe', id: selected.id });
      setBusy(false);
      if (!probed.ok) {
        setError(apiErrorMessage(probed.json, 'The probe did not complete.'));
        return;
      }
      setNotice('Probe finished. Health is taken from that probe only.');
      await load();
      return;
    }
    if (action === 'inspect') {
      const inspected = await writeFallback({
        action: 'inspect',
        id: selected.id,
        payload: { target: inspectTarget.trim() || meta(selected, 'match') },
      });
      setBusy(false);
      if (!inspected.ok) {
        setError(apiErrorMessage(inspected.json, 'The inspect did not complete.'));
        return;
      }
      const data = inspected.json?.data || inspected.json || {};
      const inspect = data.inspect || {};
      setNotice(
        inspect.matched
          ? spec.kind === 'gateway'
            ? `Inspect matched. Hits now ${inspect.hits ?? meta(selected, 'hits')}. Matching block policies reject /c/ and /w/ on this deployment.`
            : `Inspect matched. Hits now ${inspect.hits ?? meta(selected, 'hits')}.`
          : 'Inspect finished. The target did not match this policy.',
      );
      await load();
      return;
    }
    if (action === 'scan') {
      const scanned = await writeFallback({ action: 'scan', id: selected.id });
      setBusy(false);
      if (!scanned.ok) {
        setError(apiErrorMessage(scanned.json, 'The scan did not complete.'));
        return;
      }
      const data = scanned.json?.data || scanned.json || {};
      const count = Array.isArray(data.findings) ? data.findings.length : 0;
      const sources = data.sources ?? meta(selected, 'lastScanSources');
      setNotice(`Scan finished. ${count} matches from ${sources ?? 'stored'} sources.`);
      await load();
      return;
    }
    if (adapter === 'catalog') {
      const ran = await writeCatalog({ kind: spec.kind, id: selected.id, action });
      if (!ran.ok) {
        setBusy(false);
        setError(apiErrorMessage(ran.json, 'The desk action was not saved.'));
        return;
      }
    } else {
      const ran = await writeFallback({ action, id: selected.id });
      if (!ran.ok) {
        setBusy(false);
        setError(apiErrorMessage(ran.json, 'The desk action was not saved.'));
        return;
      }
    }
    setBusy(false);
    await load();
  }

  async function removeSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete ${selected.name}?`)) return;
    setBusy(true);
    if (adapter === 'catalog') {
      const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setBusy(false);
        setError(apiErrorMessage(json, 'The record was not deleted.'));
        return;
      }
    } else {
      const res = await fetch(`${deskApiPath(spec.kind)}?kind=${encodeURIComponent(spec.kind)}&id=${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setBusy(false);
        setError(apiErrorMessage(json, 'The record was not deleted.'));
        return;
      }
    }
    setBusy(false);
    setSelectedId('');
    await load();
  }

  const probeHealth = selected && meta(selected, 'lastProbeStatus') ? meta(selected, 'lastProbeStatus') : null;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={spec.title}
        description={spec.honesty}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: spec.href, label: spec.title },
          { label: spec.leaves.find((item) => item.id === leaf)?.label || leaf },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading || busy}>Refresh</ConsoleBtn>}
      />
      <ProviderStatusBanner
        connected={adapter === 'catalog'}
        provider={spec.provider}
        detail={
          adapter === 'catalog'
            ? 'Records persist on /api/portal/catalog for this account.'
            : 'Catalog storage is not reachable on this deployment.'
        }
      />
      {(spec.unavailable || []).map((line) => (
        <p key={line} className="text-xs text-text-muted-v4">
          {line}
        </p>
      ))}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {spec.meters.map((meter) => (
          <HonestMeter
            key={meter.label}
            label={meter.label}
            value={
              meter.from === 'unavailable'
                ? null
                : meter.from === 'count'
                  ? rows.length
                  : meter.from === 'healthy'
                    ? rows.some((row) => meta(row, 'lastProbeStatus'))
                      ? rows.filter((row) => meta(row, 'lastProbeStatus') === 'healthy').length
                      : null
                    : storedNumber(rows, meter.key || '')
            }
          />
        ))}
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
        {spec.probe ? <HonestMeter label="Last probe" value={probeHealth} /> : null}
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Records', value: rows.length },
          { label: 'Disabled', value: rows.filter((row) => row.status === 'disabled').length },
          { label: 'Store', value: adapter === 'catalog' ? 'catalog' : 'in-process' },
        ]}
      />
      <ConsoleTabs
        items={spec.leaves.map((item) => ({
          href: item.id === 'overview' ? spec.href : `${spec.href}/${item.id}`,
          label: item.label,
          active: item.id === leaf,
        }))}
      />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 ? <LeafLoadingPanel label={spec.title} /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing {spec.title}…</p> : null}
      {!known ? (
        <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk. Use the tabs to open a listed leaf." />
      ) : null}

      {known && (leaf === 'overview' || leaf === 'policies' || leaf === 'routes' || leaf === 'settings') ? (
        <form
          className="grid gap-3 rounded border border-hairline p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void createRecord();
          }}
        >
          <label className="space-y-1 text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="office-policy" />
          </label>
          {spec.fields.map((field) => (
            <label key={field.key} className="space-y-1 text-xs text-text-muted-v4">
              {field.label}
              {field.type === 'select' ? (
                <select className={inputClass} value={createValues[field.key] || ''} onChange={(event) => setCreateValues({ ...createValues, [field.key]: event.target.value })}>
                  <option value="">Select</option>
                  {(field.options || []).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea className="min-h-[5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={createValues[field.key] || ''} onChange={(event) => setCreateValues({ ...createValues, [field.key]: event.target.value })} placeholder={field.placeholder} />
              ) : (
                <input className={inputClass} type={field.type === 'number' ? 'number' : 'text'} value={createValues[field.key] || ''} onChange={(event) => setCreateValues({ ...createValues, [field.key]: event.target.value })} placeholder={field.placeholder} />
              )}
            </label>
          ))}
          <div className="md:col-span-2">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !createName.trim()}>{spec.createLabel}</ConsoleBtn>
          </div>
        </form>
      ) : null}

      {known && leaf === 'logs' ? (
        events.length === 0 ? (
          <ConsoleEmpty title="No desk events" hint="Empty stays empty until this desk writes a create, save, probe, inspect, scan, or delete." />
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
                {events.map((event) => (
                  <tr key={String(event.id || event.created_at)}>
                    <td>{event.created_at || '—'}</td>
                    <td>{event.action || '—'}</td>
                    <td>{event.outcome || '—'}</td>
                    <td>{event.detail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {known && leaf === 'health' ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm text-text-secondary-v4">Health is shown only after a real probe of the saved origin. A stored note is not treated as health.</p>
          {selected ? (
            <>
              <HonestMeter label="Probe status" value={meta(selected, 'lastProbeStatus') || null} />
              <HonestMeter label="Probe time" value={meta(selected, 'lastProbeAt') || null} />
              <HonestMeter label="Latency ms" value={meta(selected, 'lastProbeLatencyMs') || null} />
              <p className="text-xs text-text-muted-v4">{meta(selected, 'lastProbeDetail') || 'No probe has been recorded on this record.'}</p>
              <ConsoleBtn variant="primary" disabled={busy} onClick={() => void runAction('probe')}>{spec.probeLabel || 'Probe origin'}</ConsoleBtn>
            </>
          ) : (
            <ConsoleEmpty title="No record selected" hint="Save a pool, app, site, or route, then probe it." />
          )}
        </div>
      ) : null}

      {known && leaf !== 'logs' && !(loading && rows.length === 0) ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Filter ${spec.title}`} />
          {filtered.length === 0 ? (
            <ConsoleEmpty title={spec.emptyTitle} hint={spec.emptyHint} />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    {spec.fields.slice(0, 3).map((field) => <th key={field.key}>{field.label}</th>)}
                    {spec.probe ? <th>Health</th> : null}
                    {spec.scan ? <th>Matches</th> : null}
                    {spec.inspect ? <th>Hits</th> : null}
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>{row.name}</button>
                      </td>
                      <td>{row.status}</td>
                      {spec.fields.slice(0, 3).map((field) => <td key={field.key}>{meta(row, field.key) || '—'}</td>)}
                      {spec.probe ? <td>{meta(row, 'lastProbeStatus') || 'Unavailable'}</td> : null}
                      {spec.scan ? <td>{meta(row, 'matchCount') || meta(row, 'findingCount') || 'Unavailable'}</td> : null}
                      {spec.inspect ? <td>{meta(row, 'hits') || 'Unavailable'}</td> : null}
                      <td className="space-x-2">
                        <ConsoleBtn disabled={busy} onClick={() => { setSelectedId(row.id); void runAction(row.status === 'disabled' ? 'enable' : 'disable'); }}>
                          {row.status === 'disabled' ? 'Enable' : 'Disable'}
                        </ConsoleBtn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {known && selected && (leaf === 'settings' || leaf === 'policies' || leaf === 'routes' || leaf === 'overview') ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm font-medium">Edit {selected.name}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {spec.fields.map((field) => (
              <label key={field.key} className="space-y-1 text-xs text-text-muted-v4">
                {field.label}
                {field.type === 'select' ? (
                  <select className={inputClass} value={values[field.key] || ''} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}>
                    <option value="">Select</option>
                    {(field.options || []).map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input className={inputClass} value={values[field.key] || ''} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} />
                )}
              </label>
            ))}
          </div>
          {spec.inspect ? (
            <label className="block space-y-1 text-xs text-text-muted-v4">
              Inspect target
              <input
                className={inputClass}
                value={inspectTarget}
                onChange={(event) => setInspectTarget(event.target.value)}
                placeholder="example.com or https://example.com/path"
              />
            </label>
          ) : null}
          {spec.inspect && meta(selected, 'lastInspectDetail') ? (
            <p className="text-xs text-text-muted-v4">{meta(selected, 'lastInspectDetail')}</p>
          ) : null}
          {spec.scan && meta(selected, 'lastScanDetail') ? (
            <p className="text-xs text-text-muted-v4">{meta(selected, 'lastScanDetail')}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSelected()}>Save changes</ConsoleBtn>
            {spec.probe ? <ConsoleBtn disabled={busy} onClick={() => void runAction('probe')}>{spec.probeLabel || 'Probe'}</ConsoleBtn> : null}
            {spec.inspect ? <ConsoleBtn disabled={busy} onClick={() => void runAction('inspect')}>{spec.inspectLabel || 'Inspect'}</ConsoleBtn> : null}
            {spec.scan ? <ConsoleBtn disabled={busy} onClick={() => void runAction('scan')}>{spec.scanLabel || 'Scan'}</ConsoleBtn> : null}
            <ConsoleBtn variant="danger" disabled={busy} onClick={() => void removeSelected()}>Delete</ConsoleBtn>
          </div>
        </div>
      ) : null}

      {known && spec.scan && selected && leaf !== 'logs' ? (
        findings.length === 0 ? (
          <ConsoleEmpty
            title="No scan matches"
            hint={meta(selected, 'lastScanAt') ? 'The last scan recorded no matches in stored account text.' : 'Run a scan to read stored text and files on this account.'}
          />
        ) : (
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Name</th>
                  <th>Matcher</th>
                  <th>Snippet</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((finding, index) => (
                  <tr key={`${finding.source}-${finding.name}-${index}`}>
                    <td>{finding.source || '—'}</td>
                    <td>{finding.name || '—'}</td>
                    <td>{finding.matcher || '—'}</td>
                    <td>{finding.snippet || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  );
}
