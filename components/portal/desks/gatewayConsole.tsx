'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  GATEWAY_HONESTY,
  GATEWAY_UNAVAILABLE,
  inspectNotice,
  recordedHits,
  sanitizeGatewayPolicy,
} from '@/lib/gateway/desk';
import { GATEWAY_ACTIONS, GATEWAY_MODES, gatewayEnforcementHint, gatewayPolicyMatches } from '@/lib/gateway/match';

const KIND = 'gateway';
const PATH = '/portal/desk/gateway';
const DESK_API = '/api/portal/zt-network-desk';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

type Capabilities = {
  dnsHttpProbe?: boolean;
  deskInspect?: boolean;
  liveEdgeEnforce?: boolean;
  networkFirewall?: boolean;
};

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

function asEvents(payload: unknown): EventRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  return Array.isArray(data.events) ? (data.events as EventRow[]) : [];
}

function rowsFromGatewayPayload(payload: unknown): DeskRow[] {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : root;
  if (Array.isArray(data.resources)) return extractDeskRows({ data: { resources: data.resources } });
  return extractDeskRows(payload);
}

export function GatewayConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);
  const known = leaves.some((item) => item.id === activeLeaf) || activeLeaf === 'overview';

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities>({});
  const [adapter, setAdapter] = useState<'catalog' | 'in-process'>('catalog');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [policyMode, setPolicyMode] = useState<(typeof GATEWAY_MODES)[number]>('dns');
  const [match, setMatch] = useState('');
  const [actionNote, setActionNote] = useState<(typeof GATEWAY_ACTIONS)[number]>('record');
  const [editMode, setEditMode] = useState<(typeof GATEWAY_MODES)[number]>('dns');
  const [editMatch, setEditMatch] = useState('');
  const [editAction, setEditAction] = useState<(typeof GATEWAY_ACTIONS)[number]>('record');
  const [inspectTarget, setInspectTarget] = useState('');
  const [ready, setReady] = useState(false);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const desk = await fetch(`${DESK_API}?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const deskJson = await desk.json().catch(() => null);
      if (seq !== loadSeq.current) return;
      if (desk.ok) {
        const next = rowsFromGatewayPayload(deskJson);
        const data = deskJson?.data && typeof deskJson.data === 'object' ? deskJson.data : deskJson;
        setRows(next);
        setEvents(asEvents(deskJson));
        setAdapter(data?.adapter === 'in-process' ? 'in-process' : 'catalog');
        setCapabilities(data?.capabilities && typeof data.capabilities === 'object' ? data.capabilities : {});
        setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
        setError(null);
        return;
      }
      const catalog = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const catalogJson = await catalog.json().catch(() => null);
      if (seq !== loadSeq.current) return;
      if (!catalog.ok) {
        setError(apiErrorMessage(deskJson, apiErrorMessage(catalogJson, 'Gateway policies could not be loaded. Retry on this leaf.')));
        return;
      }
      const next = rowsFromGatewayPayload(catalogJson);
      setRows(next);
      setEvents([]);
      setAdapter('catalog');
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
      setError(null);
    } catch {
      if (seq !== loadSeq.current) return;
      setError('Gateway policies could not be loaded. Check the connection and retry.');
    } finally {
      if (seq === loadSeq.current) {
        setLoading(false);
        setReady(true);
      }
    }
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const modeLeaf = GATEWAY_MODES.includes(activeLeaf as (typeof GATEWAY_MODES)[number])
    ? (activeLeaf as (typeof GATEWAY_MODES)[number])
    : null;

  useEffect(() => {
    if (modeLeaf) setPolicyMode(modeLeaf);
  }, [modeLeaf]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const mode = meta(row, 'policyMode') || 'dns';
      if (modeLeaf && mode !== modeLeaf) return false;
      if (!q) return true;
      return `${row.name} ${row.status} ${mode} ${meta(row, 'match')} ${meta(row, 'actionNote')}`.toLowerCase().includes(q);
    });
  }, [rows, search, modeLeaf]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) {
      setEditMode('dns');
      setEditMatch('');
      setEditAction('record');
      return;
    }
    const mode = meta(selected, 'policyMode');
    const action = meta(selected, 'actionNote');
    setEditMode(GATEWAY_MODES.includes(mode as (typeof GATEWAY_MODES)[number]) ? (mode as (typeof GATEWAY_MODES)[number]) : 'dns');
    setEditMatch(meta(selected, 'match'));
    setEditAction(GATEWAY_ACTIONS.includes(action as (typeof GATEWAY_ACTIONS)[number]) ? (action as (typeof GATEWAY_ACTIONS)[number]) : 'record');
    setInspectTarget((prev) => prev || meta(selected, 'lastInspectTarget') || meta(selected, 'match'));
  }, [selected]);

  const hits = recordedHits(rows);
  const enabledCount = rows.filter((row) => row.status !== 'disabled').length;
  const blockCount = rows.filter((row) => row.status !== 'disabled' && meta(row, 'actionNote') === 'block').length;
  const previewMatch =
    selected && inspectTarget.trim()
      ? gatewayPolicyMatches(editMode, editMatch || meta(selected, 'match'), inspectTarget.trim())
      : null;

  async function deskPost(body: Record<string, unknown>) {
    const res = await fetch(DESK_API, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, ...body }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  }

  async function catalogPost(body: Record<string, unknown>) {
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, ...body }),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, json };
  }

  async function createPolicy() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const checked = sanitizeGatewayPolicy({ policyMode, match, actionNote });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await deskPost({ action: 'create', name: safeName, metadata: checked.fields });
    if (!created.ok) {
      const fallback = created.status >= 500 ? await catalogPost({ name: safeName, metadata: checked.fields }) : null;
      if (!fallback?.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback?.json || created.json, 'The gateway policy was not saved.'));
        return;
      }
    }
    setName('');
    setMatch('');
    setBusy(false);
    setNotice(
      checked.fields.actionNote === 'block'
        ? 'Block policy saved. Matching /c/ and /w/ requests return 403 while this policy stays enabled.'
        : 'Gateway policy saved. Inspect can record a hit on a real match.',
    );
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    const checked = sanitizeGatewayPolicy({ policyMode: editMode, match: editMatch, actionNote: editAction });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const saved = await deskPost({ action: 'save', id: selected.id, metadata: checked.fields });
    if (!saved.ok) {
      let failed = false;
      for (const [key, value] of Object.entries(checked.fields)) {
        const catalogSaved = await catalogPost({ id: selected.id, action: 'settings', payload: { key, value } });
        if (!catalogSaved.ok) {
          failed = true;
          setError(apiErrorMessage(catalogSaved.json, apiErrorMessage(saved.json, 'The gateway policy was not updated.')));
          break;
        }
      }
      if (failed) {
        setBusy(false);
        await load();
        return;
      }
    }
    setBusy(false);
    setNotice('Policy match and action saved. Enabled block policies apply on /c/ and /w/.');
    await load();
  }

  async function toggleSelected() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    setBusy(true);
    setError(null);
    const ran = await deskPost({ action, id: selected.id });
    if (!ran.ok) {
      const fallback = await catalogPost({ id: selected.id, action });
      if (!fallback.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback.json, apiErrorMessage(ran.json, 'The policy status was not saved.')));
        return;
      }
    }
    setBusy(false);
    setNotice(action === 'disable' ? 'Policy disabled. /c/ and /w/ skip it.' : 'Policy enabled. Matching block rules apply on /c/ and /w/.');
    await load();
  }

  async function inspectSelected() {
    if (!selected) return;
    const target = inspectTarget.trim() || meta(selected, 'match');
    if (!target) {
      setError('Provide a hostname or URL to inspect.');
      return;
    }
    setBusy(true);
    setError(null);
    const inspected = await deskPost({ action: 'inspect', id: selected.id, payload: { target } });
    setBusy(false);
    if (!inspected.ok) {
      setError(apiErrorMessage(inspected.json, 'The inspect did not complete.'));
      return;
    }
    const data = inspected.json?.data || inspected.json || {};
    const inspect = data.inspect || {};
    setNotice(inspectNotice({ matched: Boolean(inspect.matched), hits: inspect.hits, decision: inspect.decision }));
    await load();
  }

  async function probeSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    const probed = await deskPost({ action: 'probe', id: selected.id });
    setBusy(false);
    if (!probed.ok) {
      setError(apiErrorMessage(probed.json, 'The probe did not complete.'));
      return;
    }
    setNotice('Probe finished. Health is taken from that DNS, HTTP, or TCP probe only.');
    await load();
  }

  async function removeSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete gateway policy ${selected.name}? Matching /c/ and /w/ enforcement for this rule stops after delete.`)) return;
    setBusy(true);
    setError(null);
    const desk = await fetch(`${DESK_API}?kind=${encodeURIComponent(KIND)}&id=${encodeURIComponent(selected.id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!desk.ok) {
      const catalog = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE', credentials: 'include' });
      const json = await catalog.json().catch(() => null);
      if (!catalog.ok) {
        setBusy(false);
        setError(apiErrorMessage(json, 'The gateway policy was not deleted.'));
        return;
      }
    }
    setSelectedId(null);
    setBusy(false);
    setNotice('Gateway policy deleted. Empty stays empty.');
    await load();
  }

  const showCreate = known && (activeLeaf === 'overview' || activeLeaf === 'policies' || activeLeaf === 'dns' || activeLeaf === 'http' || activeLeaf === 'network');
  const showEditor = known && (activeLeaf === 'overview' || activeLeaf === 'policies' || activeLeaf === 'dns' || activeLeaf === 'http' || activeLeaf === 'network' || activeLeaf === 'settings');
  const showList = known && activeLeaf !== 'logs';
  const initialLoading = loading && !ready;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Gateway"
        description={GATEWAY_HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: PATH, label: 'Gateway' },
          { label: leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={adapter === 'catalog' && capabilities.liveEdgeEnforce !== false}
        provider="Gateway policy store"
        detail={
          capabilities.liveEdgeEnforce === false
            ? 'Policies can be stored here. Live /c/ and /w/ enforcement is not attached on this response.'
            : 'Matching block policies reject /c/ and /w/ on this deployment. Hits appear only after inspect records a match.'
        }
      />
      {GATEWAY_UNAVAILABLE.map((line) => (
        <p key={line} className="text-xs text-text-muted-v4">
          {line}
        </p>
      ))}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Policies" value={initialLoading ? null : rows.length} />
        <HonestMeter label="Enabled" value={initialLoading ? null : enabledCount} />
        <HonestMeter label="Enabled block" value={initialLoading ? null : blockCount} />
        <HonestMeter label="Inspect hits" value={initialLoading ? null : hits} unavailable="None recorded" />
      </div>
      <ConsoleStatStrip
        items={[
          { label: '/c/ /w/ enforcement', value: capabilities.liveEdgeEnforce === false ? 'not attached' : 'attached', tone: capabilities.liveEdgeEnforce === false ? 'warn' : 'good' },
          { label: 'Network firewall', value: 'not attached' },
          { label: 'Store', value: adapter === 'catalog' ? 'catalog' : 'in-process' },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting' },
        ]}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {busy ? <p className="text-sm text-text-muted-v4">Saving gateway desk change…</p> : null}
      {initialLoading ? <LeafLoadingPanel label="Gateway" /> : null}
      {loading && rows.length > 0 ? (
        <p className="text-xs text-text-muted-v4" role="status">
          Refreshing Gateway…
        </p>
      ) : null}
      {!known ? (
        <ConsoleEmpty title="Unknown leaf" hint="That Gateway sub-page is not on this desk. Use the tabs to open a listed leaf." />
      ) : null}

      {!initialLoading && showCreate ? (
        <form
          className="grid gap-3 rounded border border-hairline p-4 md:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            void createPolicy();
          }}
        >
          <label className="space-y-1 text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="office-dns" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Mode
            <select className={inputClass} value={policyMode} onChange={(event) => setPolicyMode(event.target.value as (typeof GATEWAY_MODES)[number])}>
              {GATEWAY_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Match
            <input className={inputClass} value={match} onChange={(event) => setMatch(event.target.value)} placeholder="example.com or /admin" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Action
            <select className={inputClass} value={actionNote} onChange={(event) => setActionNote(event.target.value as (typeof GATEWAY_ACTIONS)[number])}>
              {GATEWAY_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !name.trim()}>
              Save gateway policy
            </ConsoleBtn>
          </div>
        </form>
      ) : null}

      {!initialLoading && known && activeLeaf === 'logs' ? (
        events.length === 0 ? (
          <ConsoleEmpty
            title="No gateway events"
            hint="Empty stays empty until this desk writes a create, save, inspect, probe, enable, disable, delete, or a real /c/ or /w/ block."
          />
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

      {!initialLoading && showList ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter gateway policies" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No gateway policies" hint="Save a DNS, HTTP, or network policy with a match, then inspect a hostname or URL." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Mode</th>
                    <th>Match</th>
                    <th>Action</th>
                    <th>Hits</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                          {row.name}
                        </button>
                      </td>
                      <td>{row.status}</td>
                      <td>{meta(row, 'policyMode') || 'dns'}</td>
                      <td>{meta(row, 'match') || '—'}</td>
                      <td>{meta(row, 'actionNote') || 'record'}</td>
                      <td>{meta(row, 'hits') || 'None recorded'}</td>
                      <td>
                        <ConsoleBtn
                          disabled={busy}
                          onClick={() => {
                            setSelectedId(row.id);
                            void (async () => {
                              const action = row.status === 'disabled' ? 'enable' : 'disable';
                              setBusy(true);
                              setError(null);
                              const ran = await deskPost({ action, id: row.id });
                              if (!ran.ok) {
                                const fallback = await catalogPost({ id: row.id, action });
                                if (!fallback.ok) {
                                  setBusy(false);
                                  setError(apiErrorMessage(fallback.json, 'The policy status was not saved.'));
                                  return;
                                }
                              }
                              setBusy(false);
                              setNotice(action === 'disable' ? 'Policy disabled. /c/ and /w/ skip it.' : 'Policy enabled.');
                              await load();
                            })();
                          }}
                        >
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

      {!initialLoading && showEditor && selected ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm font-medium">
            {activeLeaf === 'settings' ? 'Settings' : 'Policy'} {selected.name}
          </p>
          <p className="text-xs text-text-muted-v4">{gatewayEnforcementHint(editAction, selected.status)}</p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-xs text-text-muted-v4">
              Mode
              <select className={inputClass} value={editMode} onChange={(event) => setEditMode(event.target.value as (typeof GATEWAY_MODES)[number])}>
                {GATEWAY_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Match
              <input className={inputClass} value={editMatch} onChange={(event) => setEditMatch(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Action
              <select className={inputClass} value={editAction} onChange={(event) => setEditAction(event.target.value as (typeof GATEWAY_ACTIONS)[number])}>
                {GATEWAY_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs text-text-muted-v4">
            Inspect target
            <input
              className={inputClass}
              value={inspectTarget}
              onChange={(event) => setInspectTarget(event.target.value)}
              placeholder="example.com or https://example.com/path"
            />
          </label>
          {previewMatch == null ? null : (
            <p className="text-xs text-text-muted-v4">
              Local match preview: {previewMatch ? 'this target matches the saved editors' : 'this target does not match the saved editors'}. Inspect still runs the desk probe.
            </p>
          )}
          {meta(selected, 'lastInspectDetail') ? <p className="text-xs text-text-muted-v4">{meta(selected, 'lastInspectDetail')}</p> : null}
          {meta(selected, 'lastProbeDetail') ? (
            <p className="text-xs text-text-muted-v4">
              Last probe {meta(selected, 'lastProbeStatus') || 'unrecorded'}
              {meta(selected, 'lastProbeLatencyMs') ? ` · ${meta(selected, 'lastProbeLatencyMs')} ms` : ''}: {meta(selected, 'lastProbeDetail')}
            </p>
          ) : (
            <p className="text-xs text-text-muted-v4">No probe has been recorded on this policy.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSelected()}>
              Save changes
            </ConsoleBtn>
            <ConsoleBtn disabled={busy} onClick={() => void inspectSelected()}>
              Inspect target
            </ConsoleBtn>
            <ConsoleBtn disabled={busy} onClick={() => void probeSelected()}>
              Probe match
            </ConsoleBtn>
            <ConsoleBtn disabled={busy} onClick={() => void toggleSelected()}>
              {selected.status === 'disabled' ? 'Enable' : 'Disable'}
            </ConsoleBtn>
            <ConsoleBtn variant="danger" disabled={busy} onClick={() => void removeSelected()}>
              Delete
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {!initialLoading && showEditor && !selected ? (
        <ConsoleEmpty title="No policy selected" hint="Save a gateway policy, then edit match, action, inspect, or probe from this leaf." />
      ) : null}

      {!initialLoading && known && activeLeaf === 'settings' ? (
        <div className="space-y-2 rounded border border-hairline p-4">
          <p className="text-sm font-medium">Enforcement on this deployment</p>
          <p className="text-xs text-text-muted-v4">
            {capabilities.liveEdgeEnforce === false
              ? 'This desk response did not report live /c/ and /w/ enforcement.'
              : 'Enabled matching block policies reject /c/ and /w/ using the request Host header for DNS and network modes.'}
          </p>
          <p className="text-xs text-text-muted-v4">Inspect records a hit only after a real match. Desk inspect does not invent /c/ or /w/ traffic.</p>
          <p className="text-xs text-text-muted-v4">Network firewall appliance: {capabilities.networkFirewall ? 'reported attached' : 'not attached'}.</p>
        </div>
      ) : null}
    </div>
  );
}

export default GatewayConsole;
