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

const KIND = 'dex';
const PATH = '/portal/desk/dex';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';
const TEST_KINDS = ['http', 'dns', 'path'] as const;
const HONESTY =
  'Device and path tests are stored on this account. Last-test values stay empty until a real HTTP, DNS, or path probe runs. Path tests are an HTTP GET from this deployment. This desk does not operate Tor.';

export function DexConsole({ leaf }: { leaf?: string } = {}) {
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
  const [target, setTarget] = useState('');
  const [testKind, setTestKind] = useState<(typeof TEST_KINDS)[number]>('http');
  const [editTarget, setEditTarget] = useState('');
  const [editKind, setEditKind] = useState<(typeof TEST_KINDS)[number]>('http');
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
    return rows.filter((row) => `${row.name} ${row.status} ${metaText(row, 'target')} ${metaText(row, 'testKind')} ${metaText(row, 'lastTest')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) {
      setEditTarget('');
      setEditKind('http');
      return;
    }
    const kindValue = metaText(selected, 'testKind');
    setEditTarget(metaText(selected, 'target'));
    setEditKind(TEST_KINDS.includes(kindValue as (typeof TEST_KINDS)[number]) ? (kindValue as (typeof TEST_KINDS)[number]) : 'http');
  }, [selected]);

  const tested = rows.filter((row) => metaText(row, 'lastTest') || metaText(row, 'lastProbeStatus'));
  const healthy = tested.filter((row) => (metaText(row, 'lastTest') || metaText(row, 'lastProbeStatus')) === 'healthy').length;
  const initialLoading = loading && !ready;

  async function createTest() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    if (!target.trim()) {
      setError('Save a target URL or hostname before running a probe.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await postZtCatalogDesk(KIND, { action: 'create', name: safeName, metadata: { target: target.trim(), testKind } });
    if (!created.ok) {
      const fallback = created.status >= 500 ? await postZtCatalogFallback(KIND, { name: safeName, metadata: { target: target.trim(), testKind } }) : null;
      if (!fallback?.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback?.json || created.json, 'The experience test was not saved.'));
        return;
      }
    }
    setName('');
    setTarget('');
    setBusy(false);
    setNotice('Experience test saved. Health stays empty until you run a probe.');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    if (!editTarget.trim()) {
      setError('Save a target before updating this test.');
      return;
    }
    setBusy(true);
    setError(null);
    const saved = await postZtCatalogDesk(KIND, { action: 'save', id: selected.id, metadata: { target: editTarget.trim(), testKind: editKind } });
    if (!saved.ok) {
      const first = await postZtCatalogFallback(KIND, { id: selected.id, action: 'settings', payload: { key: 'target', value: editTarget.trim() } });
      const second = first.ok
        ? await postZtCatalogFallback(KIND, { id: selected.id, action: 'settings', payload: { key: 'testKind', value: editKind } })
        : first;
      if (!second.ok) {
        setBusy(false);
        setError(apiErrorMessage(second.json, apiErrorMessage(saved.json, 'The experience test was not updated.')));
        return;
      }
    }
    setBusy(false);
    setNotice('Target and test kind saved. Run a probe to refresh health.');
    await load();
  }

  async function probeRow(row: DeskRow) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const probed = await postZtCatalogDesk(KIND, { action: 'probe', id: row.id });
    setBusy(false);
    if (!probed.ok) {
      setError(apiErrorMessage(probed.json, 'The probe did not complete.'));
      return;
    }
    const data = probed.json?.data || probed.json || {};
    const health = data.health || metaText(row, 'lastTest') || 'recorded';
    setNotice(`Probe finished. Last test is ${health}. Health is taken from that HTTP, DNS, or path probe only.`);
    await load();
  }

  async function toggleRow(row: DeskRow) {
    const action = row.status === 'disabled' ? 'enable' : 'disable';
    setBusy(true);
    setError(null);
    const ran = await postZtCatalogDesk(KIND, { action, id: row.id });
    if (!ran.ok) {
      const fallback = await postZtCatalogFallback(KIND, { id: row.id, action });
      if (!fallback.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback.json, apiErrorMessage(ran.json, 'The test status was not saved.')));
        return;
      }
    }
    setBusy(false);
    setNotice(action === 'disable' ? 'Test disabled. Probes stay blocked until you enable it.' : 'Test enabled.');
    await load();
  }

  async function removeSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete experience test ${selected.name}?`)) return;
    setBusy(true);
    const removed = await deleteZtCatalogDesk(KIND, selected.id);
    setBusy(false);
    if (!removed.ok) {
      setError(apiErrorMessage(removed.json, 'The experience test was not deleted.'));
      return;
    }
    setSelectedId(null);
    setNotice('Experience test deleted. Empty stays empty.');
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Digital experience"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: PATH, label: 'Digital experience' },
          { label: leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner
        connected={adapter === 'catalog'}
        provider="DEX test store"
        detail="Tests persist for this account. Last-test health appears only after a real probe."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Tests" value={initialLoading ? null : rows.length} />
        <HonestMeter label="Probed" value={initialLoading ? null : tested.length} unavailable="None recorded" />
        <HonestMeter label="Healthy" value={initialLoading || tested.length === 0 ? null : healthy} unavailable="None recorded" />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Store', value: adapter === 'catalog' ? 'catalog' : 'in-process' },
          { label: 'Enabled', value: rows.filter((row) => row.status !== 'disabled').length },
          { label: 'Last probe', value: selected ? metaText(selected, 'lastTest') || metaText(selected, 'lastProbeStatus') || 'Unavailable' : 'Unavailable' },
        ]}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {busy ? <p className="text-sm text-text-muted-v4">Saving digital experience change…</p> : null}
      {initialLoading ? <LeafLoadingPanel label="Digital experience" /> : null}
      {!known ? <ConsoleEmpty title="Unknown leaf" hint="That Digital experience sub-page is not on this desk. Use the tabs to open a listed leaf." /> : null}

      {!initialLoading && known && (activeLeaf === 'overview' || activeLeaf === 'tests' || activeLeaf === 'policies') ? (
        <form
          className="grid gap-3 rounded border border-hairline p-4 md:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            void createTest();
          }}
        >
          <label className="space-y-1 text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="office-http" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Target
            <input className={inputClass} value={target} onChange={(event) => setTarget(event.target.value)} placeholder="https://example.com" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Test
            <select className={inputClass} value={testKind} onChange={(event) => setTestKind(event.target.value as (typeof TEST_KINDS)[number])}>
              {TEST_KINDS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !name.trim()}>
              Save experience test
            </ConsoleBtn>
          </div>
        </form>
      ) : null}

      {!initialLoading && known && (activeLeaf === 'results' || activeLeaf === 'logs') ? (
        <div className="space-y-3">
          {tested.length === 0 ? (
            <ConsoleEmpty title="No probe results" hint="Last-test values stay empty until a public HTTP, DNS, or path probe runs. Loopback and private origins are refused." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Target</th>
                    <th>Kind</th>
                    <th>Last test</th>
                    <th>Latency</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {tested.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{metaText(row, 'target') || '—'}</td>
                      <td>{metaText(row, 'testKind') || 'http'}</td>
                      <td>{metaText(row, 'lastTest') || metaText(row, 'lastProbeStatus') || 'Unavailable'}</td>
                      <td>{metaText(row, 'lastProbeLatencyMs') || 'Unavailable'}</td>
                      <td>{metaText(row, 'lastProbeDetail') || metaText(row, 'lastTestDetail') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {events.length === 0 ? (
            <ConsoleEmpty title="No experience events" hint="Empty stays empty until this desk writes a create, save, probe, enable, disable, or delete." />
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

      {!initialLoading && known && activeLeaf !== 'logs' && activeLeaf !== 'results' ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter experience tests" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No experience tests" hint="Save a target and test kind, then run a probe." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Target</th>
                    <th>Test</th>
                    <th>Last test</th>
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
                      <td>{metaText(row, 'target') || '—'}</td>
                      <td>{metaText(row, 'testKind') || 'http'}</td>
                      <td>{metaText(row, 'lastTest') || metaText(row, 'lastProbeStatus') || 'Unavailable'}</td>
                      <td className="space-x-2">
                        <ConsoleBtn disabled={busy || row.status === 'disabled'} onClick={() => void probeRow(row)}>
                          Run test
                        </ConsoleBtn>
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

      {!initialLoading && known && selected && (activeLeaf === 'tests' || activeLeaf === 'policies' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm font-medium">
            {activeLeaf === 'settings' ? 'Settings' : 'Test'} {selected.name}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-xs text-text-muted-v4">
              Target
              <input className={inputClass} value={editTarget} onChange={(event) => setEditTarget(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Test
              <select className={inputClass} value={editKind} onChange={(event) => setEditKind(event.target.value as (typeof TEST_KINDS)[number])}>
                {TEST_KINDS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-text-muted-v4">
            Last probe {metaText(selected, 'lastProbeAt') || 'not recorded'}. Latency {metaText(selected, 'lastProbeLatencyMs') || 'Unavailable'}.{' '}
            {metaText(selected, 'lastProbeDetail') || metaText(selected, 'lastTestDetail') || 'No probe has been recorded on this test.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSelected()}>
              Save changes
            </ConsoleBtn>
            <ConsoleBtn disabled={busy || selected.status === 'disabled'} onClick={() => void probeRow(selected)}>
              Run test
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

export default DexConsole;
