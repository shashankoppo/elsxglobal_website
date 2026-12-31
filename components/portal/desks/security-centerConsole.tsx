'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import {
  CatalogDeskFrame,
  CatalogEventList,
  CatalogRecordTable,
  ConsoleBtn,
  ConsoleToolbar,
  activeCatalogLeaf,
  catalogInputClass as inputClass,
} from '@/components/portal/desks/CatalogDeskFrame';
import { catalogMeta as meta, useCatalogDesk } from '@/hooks/use-catalog-desk';
import { sanitizeCatalogName } from '@/lib/catalog/names';

const KIND = 'security-center';
const PATH = '/portal/desk/security-center';
type Severity = 'low' | 'medium' | 'high';
type FindingStatus = 'open' | 'recorded' | 'closed';

export function SecurityCenterConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Security findings could not be loaded.',
    saveError: 'The finding request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createSeverity, setCreateSeverity] = useState<Severity>('medium');
  const [createFinding, setCreateFinding] = useState('');
  const [severity, setSeverity] = useState<Severity>('medium');
  const [finding, setFinding] = useState('');
  const [findingStatus, setFindingStatus] = useState<FindingStatus>('open');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'severity')} ${meta(row, 'finding')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;
  const openCount = desk.rows.filter((row) => meta(row, 'findingStatus') === 'open' || (!meta(row, 'findingStatus') && row.status !== 'disabled')).length;

  useEffect(() => {
    if (!selected) return;
    const nextSeverity = meta(selected, 'severity');
    const nextStatus = meta(selected, 'findingStatus');
    setSeverity(nextSeverity === 'low' || nextSeverity === 'high' ? nextSeverity : 'medium');
    setFinding(meta(selected, 'finding'));
    setFindingStatus(nextStatus === 'recorded' || nextStatus === 'closed' ? nextStatus : 'open');
  }, [selected]);

  useEffect(() => {
    if (!selected || activeLeaf !== 'events') {
      if (activeLeaf !== 'events') desk.setEvents([]);
      return;
    }
    void desk.loadEvents(selected.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, activeLeaf]);

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      desk.setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    if (!(await desk.create(safeName, { severity: createSeverity, finding: createFinding, findingStatus: 'open' }))) return;
    setName('');
    setCreateFinding('');
    setCreateSeverity('medium');
    desk.setNotice('Finding stored. Severity is a stored label. Empty stays empty.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { severity, finding, findingStatus }))) return;
    desk.setNotice('Finding fields saved. No scanner feed was queried.');
  }

  async function setStatus(next: FindingStatus) {
    if (!selected) return;
    if (await desk.saveFields(selected.id, { findingStatus: next })) desk.setNotice(`Finding marked ${next}.`);
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Finding ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete finding ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The finding was not deleted.')) desk.setNotice('Finding deleted. Empty stays empty.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Security Center"
      description="Account security findings. Severity is a stored label. Empty stays empty."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="No scanner feed is attached. This desk catalogs findings you record on this account."
      provider="security-findings"
      providerDetail="No scanner feed is attached. This desk catalogs findings you record on this account."
      meters={[
        { label: 'Findings', value: desk.hasData ? desk.rows.length : null },
        { label: 'Open findings', value: desk.hasData ? openCount : null },
        { label: 'Scanner coverage', value: null },
        { label: 'Risk score', value: null },
      ]}
      live={desk.live}
      loading={desk.loading}
      refreshing={desk.refreshing}
      hasData={desk.hasData}
      error={desk.error}
      notice={desk.notice}
      busy={desk.busy}
      onRefresh={() => void desk.load()}
    >
      {activeLeaf === 'overview' || activeLeaf === 'findings' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="tls-note" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Severity
            <select className={inputClass} value={createSeverity} onChange={(event) => setCreateSeverity(event.target.value as Severity)}>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
            </select>
          </label>
          <label className="text-xs text-text-muted-v4 md:col-span-2">
            Finding
            <input className={inputClass} value={createFinding} onChange={(event) => setCreateFinding(event.target.value)} />
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record finding
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'findings' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter findings" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No findings" hint="Record a finding. Empty is not a clean bill of health from a live scanner." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Severity', 'Finding', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'severity') || '—',
                    meta(row, 'finding') || '—',
                    meta(row, 'findingStatus') || row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'findings' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Severity
                        <select className={inputClass} value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                        </select>
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Finding
                        <input className={inputClass} value={finding} onChange={(event) => setFinding(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Finding status
                        <select className={inputClass} value={findingStatus} onChange={(event) => setFindingStatus(event.target.value as FindingStatus)}>
                          <option value="open">open</option>
                          <option value="recorded">recorded</option>
                          <option value="closed">closed</option>
                        </select>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                          Save finding
                        </ConsoleBtn>
                        <ConsoleBtn disabled={desk.busy} onClick={() => void setStatus('open')}>
                          Open
                        </ConsoleBtn>
                        <ConsoleBtn disabled={desk.busy} onClick={() => void setStatus('closed')}>
                          Close
                        </ConsoleBtn>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'severity') || 'medium'} · {meta(selected, 'findingStatus') || selected.status}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn disabled={desk.busy} onClick={() => void toggle()}>
                      {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" disabled={desk.busy} onClick={() => void remove()}>
                      Delete
                    </ConsoleBtn>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {activeLeaf === 'events' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Finding events</p>
          {!selected ? (
            <ConsoleEmpty title="No finding selected" hint="Record a finding on Findings, then reopen Events." />
          ) : (
            <CatalogEventList events={desk.events} emptyTitle="No events yet" emptyHint="Desk writes appear here. Scanner telemetry is not attached." />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default SecurityCenterConsole;
