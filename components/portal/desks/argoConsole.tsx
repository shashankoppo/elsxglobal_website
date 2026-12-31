'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { Unsupported } from '@/components/portal/leaves/LeafShell';
import {
  CatalogDeskFrame,
  CatalogRecordTable,
  ConsoleBtn,
  ConsoleToolbar,
  activeCatalogLeaf,
  catalogInputClass as inputClass,
} from '@/components/portal/desks/CatalogDeskFrame';
import { catalogMeta as meta, useCatalogDesk } from '@/hooks/use-catalog-desk';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';

const KIND = 'argo';
const PATH = '/portal/desk/argo';

export function ArgoConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Routing preferences could not be loaded.',
    saveError: 'The routing preference request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createMode, setCreateMode] = useState('recorded');
  const [hostname, setHostname] = useState('');
  const [mode, setMode] = useState('recorded');
  const [statusNote, setStatusNote] = useState('recorded');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'mode')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setMode(meta(selected, 'mode') === 'prefer-origin' ? 'prefer-origin' : 'recorded');
    setStatusNote(meta(selected, 'statusNote') || 'recorded');
  }, [selected]);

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
    if (!(await desk.create(safeName, { hostname: host || '', mode: createMode, statusNote: 'recorded' }))) return;
    setName('');
    setCreateHostname('');
    setCreateMode('recorded');
    desk.setNotice('Routing preference stored. This deployment serves from the stored origin.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, mode, statusNote }))) return;
    desk.setNotice('Routing preference notes saved. Public path selection was not changed.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Preference ${action}d in inventory.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete routing preference ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The routing preference was not deleted.')) {
      desk.setNotice('Routing preference deleted. Empty stays empty.');
    }
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Smart routing"
      description="Routing preference records. Route-change actions are not available on this deployment."
      groupHref="/portal/hub/delivery"
      groupLabel="delivery"
      honesty="This deployment serves from the stored origin. Inventory pops is null. A global PoP map is not published."
      provider="routing-preference"
      providerDetail="No global routing adapter is attached. This desk stores routing preference records on this account. Route-change actions are not available."
      meters={[
        { label: 'Preferences', value: desk.hasData ? desk.rows.length : null },
        { label: 'PoPs', value: null },
        { label: 'Path latency', value: null },
        { label: 'Live routes', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'routing' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-route" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Mode note
            <select className={inputClass} value={createMode} onChange={(event) => setCreateMode(event.target.value)}>
              <option value="recorded">recorded</option>
              <option value="prefer-origin">prefer-origin</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record preference
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'routing' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter routing preferences" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No routing preferences" hint="Record a hostname preference. Empty is not a live routing map." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Mode note', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'hostname') || '—',
                    meta(row, 'mode') || 'recorded',
                    row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-xs text-text-muted-v4">Inventory notes. Live path selection is not attached.</p>
                  {activeLeaf === 'routing' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Mode note
                        <select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}>
                          <option value="recorded">recorded</option>
                          <option value="prefer-origin">prefer-origin</option>
                        </select>
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Status note
                        <input className={inputClass} value={statusNote} onChange={(event) => setStatusNote(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save preference notes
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

      {activeLeaf === 'analytics' ? (
        <Unsupported
          title="Routing analytics stay unpublished"
          hint="No global routing adapter is attached. Path latency and live route maps are not published. Preference notes remain on Routing and Settings."
        />
      ) : null}
    </CatalogDeskFrame>
  );
}

export default ArgoConsole;
