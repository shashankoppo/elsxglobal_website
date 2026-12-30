'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { apiErrorMessage, extractDeskRows, type DeskRow } from '@/lib/portal/desk-contract';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';
import { useDeskSync } from '@/hooks/use-desk-sync';

const KIND = 'turnstile';
const PATH = '/portal/desk/turnstile';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';

type EventRow = { id?: string; action?: string; outcome?: string; detail?: string; created_at?: string };

function meta(row: DeskRow | null, key: string) {
  if (!row) return '';
  const value = row.metadata?.[key];
  return value == null ? '' : String(value);
}

export function TurnstileConsole({ leaf }: { leaf?: string } = {}) {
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
  const [hostname, setHostname] = useState('');
  const [widgetMode, setWidgetMode] = useState('managed');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/catalog?kind=${encodeURIComponent(KIND)}`, { cache: 'no-store', credentials: 'include' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setRows([]);
        setError(apiErrorMessage(json, 'Challenge widgets could not be loaded.'));
        return;
      }
      const next = extractDeskRows(json);
      setRows(next);
      setSelectedId((prev) => (prev && next.some((row) => row.id === prev) ? prev : next[0]?.id || null));
    } catch {
      setRows([]);
      setError('Challenge widgets could not be loaded.');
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
    return rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'siteKey')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setWidgetMode(meta(selected, 'widgetMode') || 'managed');
  }, [selected]);

  useEffect(() => {
    if (!selected || activeLeaf !== 'analytics') {
      if (activeLeaf !== 'analytics') setEvents([]);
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
      setError(apiErrorMessage(json, 'The widget request was not saved.'));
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
    const host = hostname.trim() ? sanitizeHostname(hostname) : null;
    if (hostname.trim() && !host) {
      setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    const ok = await post({ name: safeName, metadata: { hostname: host || '', widgetMode } });
    if (!ok) return;
    setName('');
    setNotice('Widget stored. A site key is issued on create. The secret is stored as a hash.');
  }

  async function saveFields() {
    if (!selected) return;
    for (const [key, value] of Object.entries({ hostname, widgetMode })) {
      const ok = await post({ id: selected.id, action: 'settings', payload: { key, value } });
      if (!ok) return;
    }
    setNotice('Widget fields saved. Site key stays as issued.');
  }

  async function toggle() {
    if (!selected) return;
    const action = selected.status === 'disabled' ? 'enable' : 'disable';
    if (await post({ id: selected.id, action })) setNotice(`Widget ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    setBusy(true);
    const res = await fetch(`/api/portal/catalog?id=${encodeURIComponent(selected.id)}`, { method: 'DELETE', credentials: 'include' });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The widget was not deleted.'));
      return;
    }
    setNotice('Widget deleted. Empty stays empty.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Turnstile"
        description="Challenge widget records. A site key is issued on create. Challenge counts stay unpublished."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/security', label: 'security' },
          { label: 'Turnstile' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={false}
        provider="turnstile-challenge"
        detail="No challenge fleet is attached. Widgets store hostname, mode, and an issued site key on this account."
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Widgets" value={loading ? null : rows.length} />
        <HonestMeter label="Challenges solved" value={null} />
        <HonestMeter label="Challenges failed" value={null} />
        <HonestMeter label="Pass rate" value={null} />
      </div>
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <p className="text-xs text-text-muted-v4">Live sync {live ? 'connected' : 'reconnecting'} · GET /api/portal/catalog?kind=turnstile</p>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}

      {activeLeaf === 'overview' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="login-widget" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Widget mode
            <select className={inputClass} value={widgetMode} onChange={(event) => setWidgetMode(event.target.value)}>
              <option value="managed">managed</option>
              <option value="non-interactive">non-interactive</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
              Record widget
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter widgets" />
      {loading ? <p className="text-sm text-text-muted-v4">Loading widgets…</p> : null}
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No widgets" hint="Record a challenge widget. Empty is not a live challenge farm with a zero pass rate." />
      ) : null}

      {!loading && filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Hostname</th>
                  <th className="p-2">Site key</th>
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
                    <td className="p-2 text-text-muted-v4">{meta(row, 'hostname') || '—'}</td>
                    <td className="p-2 font-mono text-xs text-text-muted-v4">{meta(row, 'siteKey') || 'Issued on create'}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs font-mono text-text-muted-v4">Site key {meta(selected, 'siteKey') || 'not issued'}</p>
              <p className="text-xs text-text-muted-v4">Secret stays hashed. It is not shown after create.</p>
              {(activeLeaf === 'widgets' || activeLeaf === 'overview' || activeLeaf === 'settings') && (
                <>
                  <label className="block text-xs text-text-muted-v4">
                    Hostname
                    <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Widget mode
                    <select className={inputClass} value={widgetMode} onChange={(event) => setWidgetMode(event.target.value)}>
                      <option value="managed">managed</option>
                      <option value="non-interactive">non-interactive</option>
                    </select>
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveFields()}>
                    Save widget
                  </ConsoleBtn>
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

      {activeLeaf === 'analytics' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Widget events</p>
          <HonestMeter label="Challenge analytics" value={null} />
          {events.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Desk writes appear here. Challenge counts stay unpublished." />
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

export default TurnstileConsole;
