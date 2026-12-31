'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { CONTACT } from '@/lib/contact';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { LeafErrorPanel, LeafLoadingPanel } from '@/components/portal/leaves/LeafShell';
import {
  actionComputeCatalog,
  checkDurableObjectAlarm,
  createComputeCatalog,
  deleteComputeCatalog,
  deleteDurableObjectState,
  listComputeCatalog,
  listDurableObjectState,
  metaText,
  putDurableObjectState,
  type ComputeCatalogEvent,
  type ComputeCatalogRow,
  type DurableStateEntry,
} from '@/lib/portal/desks/compute-catalog';

const KIND = 'durable-objects' as const;
const HONESTY =
  'Named object classes with per-account key/value state on this deployment. Alarms are stored times; this desk can compare them, it does not run a timer process.';

export function DurableObjectsConsole({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const known = leaf === 'overview' || leaves.some((item) => item.id === leaf);
  const [rows, setRows] = useState<ComputeCatalogRow[]>([]);
  const [events, setEvents] = useState<ComputeCatalogEvent[]>([]);
  const [entries, setEntries] = useState<DurableStateEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [objectId, setObjectId] = useState('');
  const [objectValue, setObjectValue] = useState('');
  const [storageKey, setStorageKey] = useState('');
  const [storageValue, setStorageValue] = useState('');
  const [alarmAt, setAlarmAt] = useState('');
  const [alarmReason, setAlarmReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listComputeCatalog(KIND);
    if (!result.ok) {
      setRows([]);
      setError(result.error || 'Durable Objects could not be loaded.');
    } else {
      setRows(result.rows);
      setError('');
      setSelectedId((prev) => prev || result.rows[0]?.id || '');
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/desk/durable-objects', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.name, row.status, row.environment || '', metaText(row.metadata, 'className')].some((value) =>
        value.toLowerCase().includes(q),
      ),
    );
  }, [rows, search]);

  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  const loadState = useCallback(async (id: string) => {
    const result = await listDurableObjectState(id);
    if (!result.ok) {
      setEntries([]);
      setError(result.error || 'Stored keys could not be loaded.');
      return;
    }
    setEntries(result.entries);
    const alarm = result.entries.find((entry) => entry.key === 'alarm' || entry.key === 'alarmAt');
    if (alarm) setAlarmAt(alarm.value);
  }, []);

  useEffect(() => {
    if (!selected) {
      setEntries([]);
      return;
    }
    setClassName(metaText(selected.metadata, 'className'));
    setEnvironment(selected.environment || metaText(selected.metadata, 'environment', 'production'));
    void loadState(selected.id);
  }, [selected, loadState]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createComputeCatalog(KIND, {
      name: name.trim(),
      environment: environment.trim() || 'production',
      metadata: { className: className.trim() || name.trim(), environment: environment.trim() || 'production' },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The class was not saved.');
      return;
    }
    setName('');
    setNotice('Object class recorded.');
    await load();
  }

  async function run(action: string, payload?: Record<string, unknown>) {
    if (!selected) return false;
    setBusy(true);
    const result = await actionComputeCatalog(KIND, selected.id, action, payload);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The desk action was not saved.');
      return false;
    }
    if (result.events.length) setEvents(result.events);
    setNotice('Saved.');
    await load();
    return true;
  }

  async function saveObject() {
    if (!selected || !objectId.trim()) return;
    setBusy(true);
    const stored = await putDurableObjectState(selected.id, `object:${objectId.trim()}`, objectValue);
    setBusy(false);
    if (!stored.ok) {
      setError(stored.error || 'The object value was not stored.');
      return;
    }
    setNotice('Object value stored.');
    await loadState(selected.id);
    await loadEvents();
  }

  async function saveStorage() {
    if (!selected || !storageKey.trim()) return;
    setBusy(true);
    const stored = await putDurableObjectState(selected.id, storageKey.trim(), storageValue);
    setBusy(false);
    if (!stored.ok) {
      setError(stored.error || 'The key was not stored.');
      return;
    }
    setNotice('Key stored.');
    await loadState(selected.id);
    await loadEvents();
  }

  async function saveAlarm() {
    if (!selected || !alarmAt.trim()) return;
    setBusy(true);
    const stored = await putDurableObjectState(selected.id, 'alarm', alarmAt.trim());
    setBusy(false);
    if (!stored.ok) {
      setError(stored.error || 'The alarm time was not stored.');
      return;
    }
    setNotice('Alarm time stored. No timer process was started.');
    await loadState(selected.id);
  }

  async function checkAlarm() {
    if (!selected) return;
    setBusy(true);
    const checked = await checkDurableObjectAlarm(selected.id);
    setBusy(false);
    if (!checked.ok) {
      setError(checked.error || 'The alarm could not be checked.');
      return;
    }
    setAlarmReason(checked.reason);
    setNotice(checked.due ? 'Stored alarm time is due.' : checked.reason);
    await loadEvents();
  }

  async function removeKey(key: string) {
    if (!selected) return;
    setBusy(true);
    const removed = await deleteDurableObjectState(selected.id, key);
    setBusy(false);
    if (!removed.ok) {
      setError(removed.error || 'The key was not deleted.');
      return;
    }
    setNotice('Key deleted.');
    await loadState(selected.id);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete object class ${selected.name}?`)) return;
    setBusy(true);
    const result = await deleteComputeCatalog(selected.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The record was not deleted.');
      return;
    }
    setSelectedId('');
    setNotice('Object class deleted.');
    await load();
  }

  async function loadEvents() {
    if (!selected) return;
    const result = await actionComputeCatalog(KIND, selected.id, 'logs');
    if (result.ok) setEvents(result.events);
  }

  useEffect(() => {
    if (selected) void loadEvents();
    // Load desk events for the selected class.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  if (!known) return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Durable Objects." />;

  const objectEntries = entries.filter((entry) => entry.key.startsWith('object:'));
  const storageEntries = entries.filter((entry) => !entry.key.startsWith('object:') && entry.key !== 'alarm' && entry.key !== 'alarmAt');

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Durable Objects"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/compute', label: 'compute' },
          { label: 'Durable Objects' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ConsoleTabs
        items={(leaves.length ? leaves : [{ id: 'overview', href: '/portal/desk/durable-objects', label: 'Overview' }]).map(
          (item) => ({ href: item.href, label: item.label, active: item.id === leaf }),
        )}
      />
      <ProviderStatusBanner
        connected={false}
        provider="Account object state"
        detail="Key/value state for each class is stored and read on this deployment. A dedicated object runtime is not attached."
      />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <HonestMeter label="Classes" value={rows.length} />
        <HonestMeter label="Stored object ids" value={objectEntries.length} />
        <HonestMeter label="Stored keys" value={entries.length} />
        <HonestMeter label="Live request rate" value={null} />
      </div>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Durable Objects" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing Durable Objects…</p> : null}
      <p className="text-[11px] text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · Help {CONTACT.email.support}
      </p>

      {(leaf === 'overview' || leaf === 'classes' || leaf === 'settings') ? (
        <section className="rounded border border-hairline p-4 space-y-3">
          <h2 className="text-sm font-semibold">Record an object class</h2>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="text-xs text-text-muted-v4">
              Name
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="text-xs text-text-muted-v4">
              Class
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Counter" />
            </label>
            <label className="text-xs text-text-muted-v4">
              Environment
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
            </label>
          </div>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
            Record class
          </ConsoleBtn>
        </section>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter classes" />
      {!loading && filtered.length === 0 ? (
        <ConsoleEmpty title="No object classes" hint="Record a class name to store it on this account." />
      ) : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Class</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2 text-text-muted-v4">{metaText(row.metadata, 'className', '—')}</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              <p className="text-xs text-text-muted-v4">
                {selected.status}
                {selected.environment ? ` · ${selected.environment}` : ''}
              </p>
              {leaf === 'classes' || leaf === 'overview' || leaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Class
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={className} onChange={(e) => setClassName(e.target.value)} />
                  </label>
                  <ConsoleBtn disabled={busy} onClick={() => void run('settings', { key: 'className', value: className })}>
                    Save class
                  </ConsoleBtn>
                </div>
              ) : null}
              {leaf === 'objects' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Object id
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={objectId} onChange={(e) => setObjectId(e.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Value
                    <textarea className="mt-1 min-h-[5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={objectValue} onChange={(e) => setObjectValue(e.target.value)} />
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy || !objectId.trim()} onClick={() => void saveObject()}>
                    Save object
                  </ConsoleBtn>
                  {objectEntries.length === 0 ? (
                    <p className="text-xs text-text-muted-v4">No object values stored yet.</p>
                  ) : (
                    objectEntries.map((entry) => (
                      <div key={entry.key} className="rounded border border-hairline p-2 text-xs">
                        <button
                          type="button"
                          className="font-medium"
                          onClick={() => {
                            setObjectId(entry.key.replace(/^object:/, ''));
                            setObjectValue(entry.value);
                          }}
                        >
                          {entry.key}
                        </button>
                        <p className="mt-1 break-all text-text-muted-v4">{entry.value || '—'}</p>
                        <ConsoleBtn disabled={busy} onClick={() => void removeKey(entry.key)}>
                          Delete key
                        </ConsoleBtn>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
              {leaf === 'storage' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Key
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={storageKey} onChange={(e) => setStorageKey(e.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Value
                    <textarea className="mt-1 min-h-[5rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={storageValue} onChange={(e) => setStorageValue(e.target.value)} />
                  </label>
                  <ConsoleBtn variant="primary" disabled={busy || !storageKey.trim()} onClick={() => void saveStorage()}>
                    Save storage
                  </ConsoleBtn>
                  {storageEntries.length === 0 ? (
                    <p className="text-xs text-text-muted-v4">No storage keys yet.</p>
                  ) : (
                    storageEntries.map((entry) => (
                      <div key={entry.key} className="rounded border border-hairline p-2 text-xs">
                        <button
                          type="button"
                          className="font-medium"
                          onClick={() => {
                            setStorageKey(entry.key);
                            setStorageValue(entry.value);
                          }}
                        >
                          {entry.key}
                        </button>
                        <p className="mt-1 break-all text-text-muted-v4">{entry.value || '—'}</p>
                        <ConsoleBtn disabled={busy} onClick={() => void removeKey(entry.key)}>
                          Delete key
                        </ConsoleBtn>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
              {leaf === 'alarms' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Alarm time
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={alarmAt} onChange={(e) => setAlarmAt(e.target.value)} placeholder="2026-12-31T00:00:00.000Z" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn variant="primary" disabled={busy || !alarmAt.trim()} onClick={() => void saveAlarm()}>
                      Save alarm time
                    </ConsoleBtn>
                    <ConsoleBtn disabled={busy} onClick={() => void checkAlarm()}>
                      Check alarm
                    </ConsoleBtn>
                  </div>
                  <p className="text-xs text-text-muted-v4">
                    This stores a time and can compare it to now. It does not start a timer process.
                  </p>
                  {alarmReason ? <p className="text-xs text-text-secondary-v4">{alarmReason}</p> : null}
                </div>
              ) : null}
              {leaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Environment
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
                  </label>
                  <ConsoleBtn disabled={busy} onClick={() => void run('settings', { key: 'environment', value: environment })}>
                    Save settings
                  </ConsoleBtn>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void run(selected.status === 'disabled' ? 'enable' : 'disable')}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn onClick={() => void loadEvents()}>Reload events</ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'overview' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Stored keys for the selected class</p>
          {entries.length === 0 ? (
            <ConsoleEmpty title="No keys yet" hint="Save an object or storage key to persist state on this class." />
          ) : (
            entries.map((entry) => (
              <div key={entry.key} className="rounded border border-hairline p-3 text-sm">
                {entry.key}
                <span className="block break-all text-xs text-text-muted-v4">{entry.value || '—'}</span>
              </div>
            ))
          )}
        </div>
      ) : null}

      {leaf === 'overview' || events.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Desk events</p>
          {events.length === 0 ? (
            <ConsoleEmpty title="No events yet" hint="Empty stays empty until this desk writes a change." />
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

export default DurableObjectsConsole;
