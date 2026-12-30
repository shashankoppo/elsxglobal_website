'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'rate-limiting';
const PATH = '/portal/desk/rate-limiting';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };
type LimitAction = 'record' | 'challenge' | 'block';

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

export function RateLimitingConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const tail = pathname.replace(/\/+$/, '').split('/').pop() || KIND;
  const activeLeaf = leaf || (tail === KIND ? 'overview' : tail);

  const [rows, setRows] = useState<DeskRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [threshold, setThreshold] = useState('100');
  const [windowNote, setWindowNote] = useState('60s');
  const [limitAction, setLimitAction] = useState<LimitAction>('record');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setRows([]);
        setError(apiErrorMessage(json, 'Rate-limit rules could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
    } catch {
      setRows([]);
      setError('Rate-limit rules could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({ path: PATH, onRemoteChange: () => void load() });
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'threshold')} ${meta(row, 'limitAction')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setThreshold(meta(selected, 'threshold') || '100');
    setWindowNote(meta(selected, 'window') || '60s');
    const action = meta(selected, 'limitAction');
    setLimitAction(action === 'challenge' || action === 'block' ? action : 'record');
  }, [selected]);

  useEffect(() => {
    if (!selected || activeLeaf !== 'events') {
      if (activeLeaf !== 'events') setEvents([]);
      return;
    }
    void fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, id: selected.id, action: 'logs' }),
    })
      .then((res) => res.json().catch(() => null))
      .then((json) => setEvents(Array.isArray(json?.data?.events) ? (json.data.events as EventRow[]) : []))
      .catch(() => setEvents([]));
  }, [selected, activeLeaf]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/portal/catalog', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: KIND, ...body }),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The rate-limit request was not saved.'));
      return false;
    }
    await load();
    return true;
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const ok = await post({
      name: safeName,
      metadata: { threshold, window: windowNote, limitAction },
    });
    if (!ok) return;
    setName('');
    setNotice('Rate-limit rule stored. Threshold and action are inventory fields on this account.');
  }

  async function saveFields() {
    if (!selected) return;
    for (const [key, value] of Object.entries({ threshold, window: windowNote, limitAction })) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value } });
      if (!ok) return;
    }
    setNotice('Rule fields saved. Enforcement counts stay unpublished.');
  }

  async function setAction(next: LimitAction) {
    if (!selected) return;
    if (await post({ id: selected.id, action: 'settings', payload: { key: 'limitAction', value: next } })) {
      setNotice(`Action saved as ${next}. This desk stores intent. Live drop counts stay unpublished.`);
    }
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) setNotice(`Rule ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE', credentials: 'include' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The rate-limit rule was not deleted.'));
      return;
    }
    setNotice('Rate-limit rule deleted. Empty stays empty.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Rate limiting"
        description="Rate-limit rule records. Threshold and action are stored on this account."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/security', label: 'security' },
          { label: 'Rate limiting' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="edge-rate-limit"
        detail="No edge rate-limit adapter is attached. This desk stores threshold, window, and action on this account."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Rules" value={loading ? null : rows.length} />
        <HonestMeter label="Requests limited" value={null} />
        <HonestMeter label="Challenges" value={null} />
        <HonestMeter label="Blocks" value={null} />
      </div>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=rate-limiting</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="login-limit" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Threshold
            <input className={inputClass} value={threshold} onChange={(event) => setThreshold(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Window
            <input className={inputClass} value={windowNote} onChange={(event) => setWindowNote(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Action
            <select className={inputClass} value={limitAction} onChange={(event) => setLimitAction(event.target.value as LimitAction)}>
              <option value="record">record</option>
              <option value="challenge">challenge</option>
              <option value="block">block</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Record rule
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter rate-limit rules" />
      {loading ? <p className="text-sm text-text-muted-v4">Loading rules…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No rate-limit rules" hint="Record a threshold and action. Empty is not a live limiter with zero blocks." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Threshold</th>
                  <th className="p-2">Action</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">
                      <button type="button" className="font-medium" onClick={() => setSelectedId(row.id)}>
                        {row.name}
                      </button>
                    </td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'threshold') || '—'}</td>
                    <td className="p-2 text-text-muted-v4">{meta(row, 'limitAction') || 'record'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {(activeLeaf === 'rules' || activeLeaf === 'overview' || activeLeaf === 'settings') && (
                <>
                  <label className="block text-xs text-text-muted-v4">
                    Threshold
                    <input className={inputClass} value={threshold} onChange={(event) => setThreshold(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Window
                    <input className={inputClass} value={windowNote} onChange={(event) => setWindowNote(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Action
                    <select className={inputClass} value={limitAction} onChange={(event) => setLimitAction(event.target.value as LimitAction)}>
                      <option value="record">record</option>
                      <option value="challenge">challenge</option>
                      <option value="block">block</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields()}>
                      Save rule
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy || meta(selected, 'limitAction') === 'record'} onClick={() => void setAction('record')}>
                      Record
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy || meta(selected, 'limitAction') === 'challenge'} onClick={() => void setAction('challenge')}>
                      Challenge
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy || meta(selected, 'limitAction') === 'block'} onClick={() => void setAction('block')}>
                      Block
                    </ConsoleBtn>
                  </div>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn disabled={busy} onClick={() => void toggle()}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'events' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Limit events</p>
          {events.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Desk writes appear here. Limited-request counts stay unpublished." />
          ) : (
            events.map((event, index) => (
              <div key={event.id || String(index)} className="rounded border border-hairline p-3 text-sm">
                {(event.action || 'event') + ' · ' + (event.outcome || event.detail || '')}
                <span className="block text-xs text-text-muted-v4">{event.created_at}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

export default RateLimitingConsole;
