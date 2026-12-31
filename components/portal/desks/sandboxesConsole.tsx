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
  createComputeCatalog,
  deleteComputeCatalog,
  listComputeCatalog,
  metaText,
  type ComputeCatalogEvent,
  type ComputeCatalogRow,
} from '@/lib/portal/desks/compute-catalog';

const KIND = 'sandboxes' as const;
const HONESTY =
  'Sandbox names are stored on this account. Sandbox runtime is not available, and this desk does not start a process.';

export function SandboxesConsole({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const known = leaf === 'overview' || leaves.some((item) => item.id === leaf);
  const [rows, setRows] = useState<ComputeCatalogRow[]>([]);
  const [events, setEvents] = useState<ComputeCatalogEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('production');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const result = await listComputeCatalog(KIND);
    if (!result.ok) {
      setRows([]);
      setError(result.error || 'Sandboxes could not be loaded.');
    } else {
      setRows(result.rows);
      setError('');
      setSelectedId((prev) => prev || result.rows[0]?.id || '');
    }
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/desk/sandboxes', onRemoteChange: () => void load() });

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => [row.name, row.status, metaText(row.metadata, 'notes')].some((value) => value.toLowerCase().includes(q)));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setEnvironment(selected.environment || metaText(selected.metadata, 'environment', 'production'));
    setNotes(metaText(selected.metadata, 'notes'));
  }, [selected]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    const result = await createComputeCatalog(KIND, {
      name: name.trim(),
      environment: environment.trim() || 'production',
      metadata: { environment: environment.trim() || 'production', notes },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The sandbox was not saved.');
      return;
    }
    setName('');
    setNotice('Sandbox record saved. Sandbox runtime is not available.');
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

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete sandbox ${selected.name}?`)) return;
    setBusy(true);
    const result = await deleteComputeCatalog(selected.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'The record was not deleted.');
      return;
    }
    setSelectedId('');
    await load();
  }

  async function loadLogs() {
    if (!selected) return;
    const result = await actionComputeCatalog(KIND, selected.id, 'logs');
    if (!result.ok) {
      setError(result.error || 'Logs could not be loaded.');
      setEvents([]);
      return;
    }
    setEvents(result.events);
  }

  useEffect(() => {
    if ((leaf === 'logs' || leaf === 'overview') && selected) void loadLogs();
    // Load desk events when logs or overview opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaf, selected?.id]);

  async function saveSettings() {
    const envSaved = await run('settings', { key: 'environment', value: environment });
    if (!envSaved) return;
    await run('settings', { key: 'notes', value: notes });
  }

  if (!known) return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on Sandboxes." />;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Sandboxes"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/hub/compute', label: 'compute' },
          { label: 'Sandboxes' },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ConsoleTabs
        items={(leaves.length ? leaves : [{ id: 'overview', href: '/portal/desk/sandboxes', label: 'Overview' }]).map((item) => ({
          href: item.href,
          label: item.label,
          active: item.id === leaf,
        }))}
      />
      <ProviderStatusBanner
        connected={false}
        provider="Sandbox runtime"
        detail="Sandbox runtime is not available. CPU, memory, and process logs are not attached. Names stay as catalog records only."
      />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <HonestMeter label="Sandboxes" value={rows.length} />
        <HonestMeter label="Sandbox runtime" value="Not available" />
        <HonestMeter label="Live CPU" value={null} />
        <HonestMeter label="Live memory" value={null} />
      </div>
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {loading && rows.length === 0 && !error ? <LeafLoadingPanel label="Sandboxes" /> : null}
      {loading && rows.length > 0 ? <p className="text-xs text-text-muted-v4">Refreshing sandboxes…</p> : null}
      <p className="text-[11px] text-text-muted-v4">
        Live sync {live ? 'connected' : 'reconnecting'} · Help {CONTACT.email.support}
      </p>

      {(leaf === 'overview' || leaf === 'runtimes') ? (
        <section className="rounded border border-hairline p-4 space-y-3">
          <h2 className="text-sm font-semibold">Record a sandbox</h2>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="text-xs text-text-muted-v4">
              Name
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="text-xs text-text-muted-v4">
              Environment
              <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
            </label>
          </div>
          <label className="block text-xs text-text-muted-v4">
            Notes
            <textarea className="mt-1 min-h-[4rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <ConsoleBtn variant="primary" disabled={busy || !name.trim()} onClick={() => void create()}>
            Record sandbox
          </ConsoleBtn>
        </section>
      ) : null}

      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter sandboxes" />
      {!loading && filtered.length === 0 ? <ConsoleEmpty title="No sandboxes" hint="Record a sandbox name to store it on this account." /> : null}

      {filtered.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Runtime</th>
                  <th className="p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-hairline cursor-pointer" onClick={() => setSelectedId(row.id)}>
                    <td className="p-2 font-medium">{row.name}</td>
                    <td className="p-2 text-text-muted-v4">Not available</td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <div className="space-y-3 rounded border border-hairline p-3">
              <p className="text-sm font-medium">{selected.name}</p>
              {leaf === 'runtimes' || leaf === 'overview' ? (
                <div className="space-y-2">
                  <p className="text-xs text-text-muted-v4">Sandbox runtime: not available</p>
                  <p className="text-xs text-text-muted-v4">Launch and run controls are removed. This desk cannot start a process.</p>
                </div>
              ) : null}
              {leaf === 'settings' ? (
                <div className="space-y-2">
                  <label className="block text-xs text-text-muted-v4">
                    Environment
                    <input className="mt-1 h-8 w-full rounded border border-hairline bg-background px-2 text-sm" value={environment} onChange={(e) => setEnvironment(e.target.value)} />
                  </label>
                  <label className="block text-xs text-text-muted-v4">
                    Notes
                    <textarea className="mt-1 min-h-[4rem] w-full rounded border border-hairline bg-background px-2 py-1 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  </label>
                  <ConsoleBtn disabled={busy} onClick={() => void saveSettings()}>
                    Save settings
                  </ConsoleBtn>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn onClick={() => void run(selected.status === 'disabled' ? 'enable' : 'disable')}>
                  {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                </ConsoleBtn>
                <ConsoleBtn variant="danger" onClick={() => void remove()}>
                  Delete
                </ConsoleBtn>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'logs' || leaf === 'overview' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Desk events</p>
          <p className="text-xs text-text-muted-v4">Sandbox process logs are not available. These rows are catalog writes only.</p>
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

export default SandboxesConsole;
