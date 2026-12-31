'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import { apiErrorMessage, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  deleteZtCatalogDesk,
  loadZtCatalogDesk,
  metaText,
  postZtCatalogDesk,
  postZtCatalogFallback,
  type ZtCatalogEvent,
} from '@/lib/zerotrust/catalogDeskClient';

const KIND = 'browser-isolation';
const PATH = '/portal/desk/browser-isolation';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';
const STATUSES = ['recorded', 'disabled'] as const;
const HONESTY =
  'Isolation policies are stored on this account. Isolate fleets are not attached. Session launch is unavailable. Isolated session counts stay Unavailable.';

export function BrowserIsolationConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);
  const known = leaves.some((item) => item.id === activeLeaf) || activeLeaf === 'overview';

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<ZtCatalogEvent[]>([]);
  const [adapter, setAdapter] = useState<'catalog' | 'in-process'>('catalog');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [policy, setPolicy] = useState('default');
  const [match, setMatch] = useState('');
  const [isolationStatus, setIsolationStatus] = useState<(typeof STATUSES)[number]>('recorded');
  const [editPolicy, setEditPolicy] = useState('');
  const [editMatch, setEditMatch] = useState('');
  const [editStatus, setEditStatus] = useState<(typeof STATUSES)[number]>('recorded');
  const [ready, setReady] = useState(false);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    const next = await loadZtCatalogDesk(KIND);
    if (seq !== loadSeq.current) return;
    if (!next.ok) {
      setRows([]);
      setEvents([]);
      setError(next.error);
      setLoading(false);
      setReady(true);
      return;
    }
    setRows(next.rows);
    setEvents(next.events);
    setAdapter(next.adapter);
    setSelectedId((prev) => (prev && next.rows.some((row) => row.id === prev) ? prev : next.rows[0]?.id || null));
    setError(null);
    setLoading(false);
    setReady(true);
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${metaText(row, 'policy')} ${metaText(row, 'match')} ${metaText(row, 'isolationStatus')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const initialLoading = loading && !ready;

  useEffect(() => {
    if (!selected) {
      setEditPolicy('');
      setEditMatch('');
      setEditStatus('recorded');
      return;
    }
    const statusValue = metaText(selected, 'isolationStatus');
    setEditPolicy(metaText(selected, 'policy'));
    setEditMatch(metaText(selected, 'match'));
    setEditStatus(STATUSES.includes(statusValue as (typeof STATUSES)[number]) ? (statusValue as (typeof STATUSES)[number]) : 'recorded');
  }, [selected]);

  async function createPolicy() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    if (!match.trim()) {
      setError('Save a match hostname or path before storing this isolation policy.');
      return;
    }
    setBusy(true);
    setError(null);
    const metadata = { policy: policy.trim() || 'default', match: match.trim(), isolationStatus };
    const created = await postZtCatalogDesk(KIND, { action: 'create', name: safeName, metadata });
    if (!created.ok) {
      const fallback = created.status >= 500 ? await postZtCatalogFallback(KIND, { name: safeName, metadata }) : null;
      if (!fallback?.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback?.json || created.json, 'The isolation policy was not saved.'));
        return;
      }
    }
    setName('');
    setMatch('');
    setBusy(false);
    setNotice('Isolation policy saved. Session launch stays unavailable because isolate fleets are not attached.');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    const metadata = { policy: editPolicy.trim(), match: editMatch.trim(), isolationStatus: editStatus };
    const saved = await postZtCatalogDesk(KIND, { action: 'save', id: selected.id, metadata });
    if (!saved.ok) {
      let failed = false;
      for (const [key, value] of Object.entries(metadata)) {
        const catalogSaved = await postZtCatalogFallback(KIND, { id: selected.id, action: 'settings', payload: { key, value } });
        if (!catalogSaved.ok) {
          failed = true;
          setError(apiErrorMessage(catalogSaved.json, apiErrorMessage(saved.json, 'The isolation policy was not updated.')));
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
    setNotice('Isolation policy saved. Isolated sessions were not launched.');
    await load();
  }

  async function toggleRow(row: DeskRow) {
    const action = row.status === 'disabled' ? 'enable' : 'disable';
    setBusy(true);
    const ran = await postZtCatalogDesk(KIND, { action, id: row.id });
    if (!ran.ok) {
      const fallback = await postZtCatalogFallback(KIND, { id: row.id, action });
      if (!fallback.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback.json, 'The policy status was not saved.'));
        return;
      }
    }
    setBusy(false);
    await load();
  }

  async function removeSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete isolation policy ${selected.name}?`)) return;
    setBusy(true);
    const removed = await deleteZtCatalogDesk(KIND, selected.id);
    setBusy(false);
    if (!removed.ok) {
      setError(apiErrorMessage(removed.json, 'The isolation policy was not deleted.'));
      return;
    }
    setSelectedId(null);
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Browser isolation"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: PATH, label: 'Browser isolation' },
          { label: leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner connected={adapter === 'catalog'} provider="Isolation policy store" detail="Policies can be stored here. Isolate fleet launch is unavailable on this deployment." />
      <p className="text-xs text-text-muted-v4">Isolate fleet launch is unavailable on this deployment.</p>
      <p className="text-xs text-text-muted-v4">Isolated session counts stay Unavailable.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Policies" value={initialLoading ? null : rows.length} />
        <HonestMeter label="Enabled" value={initialLoading ? null : rows.filter((row) => row.status !== 'disabled').length} />
        <HonestMeter label="Isolated sessions" value={null} unavailable="Unavailable" />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleStatStrip items={[{ label: 'Store', value: adapter === 'catalog' ? 'catalog' : 'in-process' }, { label: 'Isolate fleet', value: 'not attached' }, { label: 'Launch', value: 'unavailable' }]} />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {busy ? <p className="text-sm text-text-muted-v4">Saving browser isolation change…</p> : null}
      {initialLoading ? <LeafLoadingPanel label="Browser isolation" /> : null}
      {!known ? <ConsoleEmpty title="Unknown leaf" hint="That isolation sub-page is not on this desk." /> : null}

      {!initialLoading && known && (activeLeaf === 'overview' || activeLeaf === 'policies') ? (
        <form
          className="grid gap-3 rounded border border-hairline p-4 md:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            void createPolicy();
          }}
        >
          <label className="space-y-1 text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="untrusted-hosts" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Policy
            <input className={inputClass} value={policy} onChange={(event) => setPolicy(event.target.value)} placeholder="default" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Match
            <input className={inputClass} value={match} onChange={(event) => setMatch(event.target.value)} placeholder="untrusted.example" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Status
            <select className={inputClass} value={isolationStatus} onChange={(event) => setIsolationStatus(event.target.value as (typeof STATUSES)[number])}>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !name.trim()}>
              Save isolation policy
            </ConsoleBtn>
          </div>
        </form>
      ) : null}

      {!initialLoading && known && (activeLeaf === 'sessions' || activeLeaf === 'logs') ? (
        <div className="space-y-3">
          <ConsoleEmpty title="Isolated sessions unavailable" hint="Isolate fleets are not attached. Session launch stays unavailable. Isolated session counts stay Unavailable." />
          {events.length === 0 ? (
            <ConsoleEmpty title="No isolation events" hint="Empty stays empty until this desk writes a create, save, enable, disable, or delete. Session launch is not attached." />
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
          )}
        </div>
      ) : null}

      {!initialLoading && known && activeLeaf !== 'logs' && activeLeaf !== 'sessions' ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter isolation policies" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No isolation policies" hint="Save a policy and match. Isolate fleets are not attached, so sessions cannot be launched here." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Policy</th>
                    <th>Match</th>
                    <th>Isolation</th>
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
                      <td>{metaText(row, 'policy') || '—'}</td>
                      <td>{metaText(row, 'match') || '—'}</td>
                      <td>{metaText(row, 'isolationStatus') || 'recorded'}</td>
                      <td>
                        <ConsoleBtn disabled={busy} onClick={() => void toggleRow(row)}>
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

      {!initialLoading && known && selected && (activeLeaf === 'policies' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm font-medium">
            {activeLeaf === 'settings' ? 'Settings' : 'Policy'} {selected.name}
          </p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-xs text-text-muted-v4">
              Policy
              <input className={inputClass} value={editPolicy} onChange={(event) => setEditPolicy(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Match
              <input className={inputClass} value={editMatch} onChange={(event) => setEditMatch(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Status
              <select className={inputClass} value={editStatus} onChange={(event) => setEditStatus(event.target.value as (typeof STATUSES)[number])}>
                {STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-text-muted-v4">Launch isolated session is unavailable. Isolate fleets are not attached on this deployment.</p>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSelected()}>
              Save changes
            </ConsoleBtn>
            <ConsoleBtn disabled title="Isolate fleet launch is unavailable on this deployment.">
              Launch isolated session
            </ConsoleBtn>
            <ConsoleBtn variant="danger" disabled={busy} onClick={() => void removeSelected()}>
              Delete
            </ConsoleBtn>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default BrowserIsolationConsole;
