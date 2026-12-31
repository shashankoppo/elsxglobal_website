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
  catalogAreaClass as areaClass,
  catalogInputClass as inputClass,
} from '@/components/portal/desks/CatalogDeskFrame';
import { catalogMeta as meta, useCatalogDesk } from '@/hooks/use-catalog-desk';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';

const KIND = 'page-shield';
const PATH = '/portal/desk/page-shield';

export function PageShieldConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Script inventories could not be loaded.',
    saveError: 'The script inventory request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createScripts, setCreateScripts] = useState('');
  const [hostname, setHostname] = useState('');
  const [scripts, setScripts] = useState('');
  const [lastScan, setLastScan] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'scripts')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setScripts(meta(selected, 'scripts'));
    setLastScan(meta(selected, 'lastScan'));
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
    const host = createHostname.trim() ? sanitizeHostname(createHostname) : null;
    if (createHostname.trim() && !host) {
      desk.setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    if (!(await desk.create(safeName, { hostname: host || '', scripts: createScripts, lastScan: '' }))) return;
    setName('');
    setCreateHostname('');
    setCreateScripts('');
    desk.setNotice('Script inventory stored. Last scan stays empty until you store a note.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, scripts, lastScan }))) return;
    desk.setNotice('Inventory fields saved. No live page scan was started.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Inventory ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete script inventory ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The script inventory was not deleted.')) {
      desk.setNotice('Script inventory deleted. Empty stays empty.');
    }
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Page Shield"
      description="Client-side script inventory. Last scan stays empty until you store it."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="No client-side scanner is attached. Script hosts and scan notes are stored on this account."
      provider="page-scanner"
      providerDetail="No client-side scanner is attached. This desk stores script hosts and scan notes on this account."
      meters={[
        { label: 'Inventories', value: desk.hasData ? desk.rows.length : null },
        { label: 'Scripts seen', value: null },
        { label: 'Malicious scripts', value: null },
        { label: 'Last live scan', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'scripts' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-2">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="marketing-scripts" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4 md:col-span-2">
            Scripts
            <textarea className={areaClass} value={createScripts} onChange={(event) => setCreateScripts(event.target.value)} placeholder="assets.example.com/app.js" />
          </label>
          <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
            Record inventory
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'scripts' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter script inventories" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No script inventories" hint="Record a hostname inventory. Empty is not a live scan with zero findings." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Last scan note', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'hostname') || '—',
                    meta(row, 'lastScan') || '—',
                    row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'scripts' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Scripts
                        <textarea className={areaClass} value={scripts} onChange={(event) => setScripts(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Last scan note
                        <input className={inputClass} value={lastScan} onChange={(event) => setLastScan(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save inventory
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save settings
                      </ConsoleBtn>
                    </>
                  ) : null}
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
          <p className="text-sm font-medium">Scan events</p>
          {!selected ? (
            <ConsoleEmpty title="No inventory selected" hint="Record an inventory on Scripts, then reopen Events." />
          ) : (
            <CatalogEventList events={desk.events} emptyTitle="No events yet" emptyHint="Desk writes appear here. Live page scans are not attached." />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default PageShieldConsole;
