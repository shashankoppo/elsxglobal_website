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
  parseZtFindings,
  postZtCatalogDesk,
  postZtCatalogFallback,
  type ZtCatalogEvent,
} from '@/lib/zerotrust/catalogDeskClient';

const KIND = 'casb';
const PATH = '/portal/desk/casb';
const inputClass = 'h-8 w-full rounded border border-hairline bg-background px-2 text-sm text-text-primary-v4';
const APPS = ['all', 'catalog', 'kv', 'workers', 'pages', 'mail', 'storage'] as const;
const SEVERITIES = ['low', 'medium', 'high'] as const;
const HONESTY =
  'CASB profiles are stored on this account. Scan reads stored text and files this account already has (catalog, KV, workers, pages, mailboxes, storage). Findings come from that local scan only. No third-party SaaS scanner fleet is attached.';

export function CasbConsole({ leaf }: { leaf?: string } = {}) {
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
  const [app, setApp] = useState<(typeof APPS)[number]>('all');
  const [finding, setFinding] = useState('');
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('medium');
  const [editApp, setEditApp] = useState<(typeof APPS)[number]>('all');
  const [editFinding, setEditFinding] = useState('');
  const [editSeverity, setEditSeverity] = useState<(typeof SEVERITIES)[number]>('medium');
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
    return rows.filter((row) => `${row.name} ${row.status} ${metaText(row, 'app')} ${metaText(row, 'finding')} ${metaText(row, 'severity')}`.toLowerCase().includes(q));
  }, [rows, search]);
  const selected = filtered.find((row) => row.id === selectedId) || filtered[0] || null;
  const findings = (activeLeaf === 'findings' || activeLeaf === 'logs' ? rows : selected ? [selected] : []).flatMap((row) =>
    parseZtFindings(row).map((item) => ({ ...item, name: item.name || row.name }))
  );
  const findingTotal = rows.reduce((sum, row) => sum + (Number(metaText(row, 'findingCount')) || 0), 0);
  const scanned = rows.some((row) => metaText(row, 'findingCount') || metaText(row, 'lastScanAt'));
  const initialLoading = loading && !ready;

  useEffect(() => {
    if (!selected) {
      setEditApp('all');
      setEditFinding('');
      setEditSeverity('medium');
      return;
    }
    const appValue = metaText(selected, 'app');
    const sevValue = metaText(selected, 'severity');
    setEditApp(APPS.includes(appValue as (typeof APPS)[number]) ? (appValue as (typeof APPS)[number]) : 'all');
    setEditFinding(metaText(selected, 'finding'));
    setEditSeverity(SEVERITIES.includes(sevValue as (typeof SEVERITIES)[number]) ? (sevValue as (typeof SEVERITIES)[number]) : 'medium');
  }, [selected]);

  async function createProfile() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    setBusy(true);
    setError(null);
    const created = await postZtCatalogDesk(KIND, {
      action: 'create',
      name: safeName,
      metadata: { app, finding: finding.trim(), severity },
    });
    if (!created.ok) {
      const fallback = created.status >= 500 ? await postZtCatalogFallback(KIND, { name: safeName, metadata: { app, finding: finding.trim(), severity } }) : null;
      if (!fallback?.ok) {
        setBusy(false);
        setError(apiErrorMessage(fallback?.json || created.json, 'The CASB profile was not saved.'));
        return;
      }
    }
    setName('');
    setFinding('');
    setBusy(false);
    setNotice('CASB profile saved. Findings stay empty until a local scan writes them.');
    await load();
  }

  async function saveSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    const metadata = { app: editApp, finding: editFinding.trim(), severity: editSeverity };
    const saved = await postZtCatalogDesk(KIND, { action: 'save', id: selected.id, metadata });
    if (!saved.ok) {
      let failed = false;
      for (const [key, value] of Object.entries(metadata)) {
        const catalogSaved = await postZtCatalogFallback(KIND, { id: selected.id, action: 'settings', payload: { key, value } });
        if (!catalogSaved.ok) {
          failed = true;
          setError(apiErrorMessage(catalogSaved.json, apiErrorMessage(saved.json, 'The CASB profile was not updated.')));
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
    setNotice('CASB profile saved.');
    await load();
  }

  async function scanRow(row: DeskRow) {
    setBusy(true);
    setError(null);
    const scannedRes = await postZtCatalogDesk(KIND, { action: 'scan', id: row.id });
    setBusy(false);
    if (!scannedRes.ok) {
      setError(apiErrorMessage(scannedRes.json, 'The scan did not complete.'));
      return;
    }
    const data = scannedRes.json?.data || scannedRes.json || {};
    const count = Array.isArray(data.findings) ? data.findings.length : 0;
    setNotice(`Scan finished. ${count} findings from ${data.sources ?? 'stored'} sources. No SaaS scanner fleet ran.`);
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
        setError(apiErrorMessage(fallback.json, 'The profile status was not saved.'));
        return;
      }
    }
    setBusy(false);
    await load();
  }

  async function removeSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete CASB profile ${selected.name}?`)) return;
    setBusy(true);
    const removed = await deleteZtCatalogDesk(KIND, selected.id);
    setBusy(false);
    if (!removed.ok) {
      setError(apiErrorMessage(removed.json, 'The CASB profile was not deleted.'));
      return;
    }
    setSelectedId(null);
    await load();
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="CASB"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: PATH, label: 'CASB' },
          { label: leaves.find((item) => item.id === activeLeaf)?.label || activeLeaf },
        ]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading || busy}>
            Refresh
          </ConsoleBtn>
        }
      />
      <ProviderStatusBanner connected={adapter === 'catalog'} provider="CASB profile store" detail="Scan covers stored account text and files only. A SaaS scanner fleet is not attached." />
      <p className="text-xs text-text-muted-v4">A SaaS scanner fleet is not attached. Scan covers stored account text and files only.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Profiles" value={initialLoading ? null : rows.length} />
        <HonestMeter label="Findings" value={initialLoading || !scanned ? null : findingTotal} unavailable="None recorded" />
        <HonestMeter label="Enabled" value={initialLoading ? null : rows.filter((row) => row.status !== 'disabled').length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      <ConsoleStatStrip items={[{ label: 'Store', value: adapter === 'catalog' ? 'catalog' : 'in-process' }, { label: 'SaaS scanner fleet', value: 'not attached' }]} />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      {error ? <LeafErrorPanel message={error} onRetry={() => void load()} /> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {busy ? <p className="text-sm text-text-muted-v4">Saving CASB desk change…</p> : null}
      {initialLoading ? <LeafLoadingPanel label="CASB" /> : null}
      {!known ? <ConsoleEmpty title="Unknown leaf" hint="That CASB sub-page is not on this desk." /> : null}

      {!initialLoading && known && (activeLeaf === 'overview' || activeLeaf === 'scans' || activeLeaf === 'policies') ? (
        <form
          className="grid gap-3 rounded border border-hairline p-4 md:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            void createProfile();
          }}
        >
          <label className="space-y-1 text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="mail-share" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            App
            <select className={inputClass} value={app} onChange={(event) => setApp(event.target.value as (typeof APPS)[number])}>
              {APPS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Finding
            <input className={inputClass} value={finding} onChange={(event) => setFinding(event.target.value)} placeholder="public share" />
          </label>
          <label className="space-y-1 text-xs text-text-muted-v4">
            Severity
            <select className={inputClass} value={severity} onChange={(event) => setSeverity(event.target.value as (typeof SEVERITIES)[number])}>
              {SEVERITIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !name.trim()}>
              Save CASB profile
            </ConsoleBtn>
          </div>
        </form>
      ) : null}

      {!initialLoading && known && (activeLeaf === 'findings' || activeLeaf === 'logs') ? (
        <div className="space-y-3">
          {events.length === 0 ? (
            <ConsoleEmpty title="No CASB events" hint="Empty stays empty until this desk writes a create, save, scan, enable, disable, or delete." />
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
          {findings.length === 0 ? (
            <ConsoleEmpty title="No scan findings" hint="Run a scan on Scans. Findings come from stored account text only." />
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
                  {findings.map((item, index) => (
                    <tr key={`${item.source}-${item.name}-${index}`}>
                      <td>{item.source || '—'}</td>
                      <td>{item.name || '—'}</td>
                      <td>{item.matcher || '—'}</td>
                      <td>{item.snippet || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {!initialLoading && known && activeLeaf !== 'logs' && activeLeaf !== 'findings' ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter CASB profiles" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No CASB profiles" hint="Save an app and finding string, then scan stored account text." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>App</th>
                    <th>Finding</th>
                    <th>Severity</th>
                    <th>Findings</th>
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
                      <td>{metaText(row, 'app') || 'all'}</td>
                      <td>{metaText(row, 'finding') || '—'}</td>
                      <td>{metaText(row, 'severity') || '—'}</td>
                      <td>{metaText(row, 'findingCount') || 'Unavailable'}</td>
                      <td className="space-x-2">
                        <ConsoleBtn disabled={busy || row.status === 'disabled'} onClick={() => void scanRow(row)}>
                          Scan stored text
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

      {!initialLoading && known && selected && (activeLeaf === 'scans' || activeLeaf === 'policies' || activeLeaf === 'settings' || activeLeaf === 'overview') ? (
        <div className="space-y-3 rounded border border-hairline p-4">
          <p className="text-sm font-medium">
            {activeLeaf === 'settings' ? 'Settings' : 'Profile'} {selected.name}
          </p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-xs text-text-muted-v4">
              App
              <select className={inputClass} value={editApp} onChange={(event) => setEditApp(event.target.value as (typeof APPS)[number])}>
                {APPS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Finding
              <input className={inputClass} value={editFinding} onChange={(event) => setEditFinding(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs text-text-muted-v4">
              Severity
              <select className={inputClass} value={editSeverity} onChange={(event) => setEditSeverity(event.target.value as (typeof SEVERITIES)[number])}>
                {SEVERITIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {metaText(selected, 'lastScanDetail') ? <p className="text-xs text-text-muted-v4">{metaText(selected, 'lastScanDetail')}</p> : null}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void saveSelected()}>
              Save changes
            </ConsoleBtn>
            <ConsoleBtn disabled={busy || selected.status === 'disabled'} onClick={() => void scanRow(selected)}>
              Scan stored text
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

export default CasbConsole;
