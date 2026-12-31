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

const KIND = 'waiting-room';
const PATH = '/portal/desk/waiting-room';

export function WaitingRoomConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Waiting rooms could not be loaded.',
    saveError: 'The waiting room request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createCapacity, setCreateCapacity] = useState('100');
  const [createRoomStatus, setCreateRoomStatus] = useState('recorded');
  const [hostname, setHostname] = useState('');
  const [capacity, setCapacity] = useState('100');
  const [roomStatus, setRoomStatus] = useState('recorded');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'capacity')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setCapacity(meta(selected, 'capacity') || '100');
    setRoomStatus(meta(selected, 'roomStatus') === 'disabled' ? 'disabled' : 'recorded');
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
    if (!(await desk.create(safeName, { hostname: host || '', capacity: createCapacity, roomStatus: createRoomStatus }))) return;
    setName('');
    setCreateHostname('');
    setCreateCapacity('100');
    setCreateRoomStatus('recorded');
    desk.setNotice('Waiting room stored. Capacity is a stored field. Admit and queue controls are not available.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, capacity, roomStatus }))) return;
    desk.setNotice('Waiting room fields saved. A live queue is not attached.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Room ${action}d in inventory.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete waiting room ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The waiting room was not deleted.')) desk.setNotice('Waiting room deleted. Empty stays empty.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Waiting Room"
      description="Waiting room records. Capacity is a stored field. Admit, queue, and live reset controls are not available on this deployment."
      groupHref="/portal/hub/delivery"
      groupLabel="delivery"
      honesty="No queue adapter is attached. Hostname and capacity are stored on this account. Live admit and queue controls are not available."
      provider="waiting-room-notes"
      providerDetail="No queue adapter is attached. This desk stores hostname and capacity records. Live admit and queue controls are not available."
      meters={[
        { label: 'Rooms', value: desk.hasData ? desk.rows.length : null },
        { label: 'Queued visitors', value: null },
        { label: 'Estimated wait', value: null },
        { label: 'Admitted', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'rooms' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="sale-room" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Capacity note
            <input className={inputClass} value={createCapacity} onChange={(event) => setCreateCapacity(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Room status
            <select className={inputClass} value={createRoomStatus} onChange={(event) => setCreateRoomStatus(event.target.value)}>
              <option value="recorded">recorded</option>
              <option value="disabled">disabled</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record room
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'rooms' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter waiting rooms" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No waiting rooms" hint="Record a hostname and capacity. Empty is not a live queue with zero visitors." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Capacity note', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'hostname') || '—',
                    meta(row, 'capacity') || '—',
                    meta(row, 'roomStatus') || row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-xs text-text-muted-v4">Inventory record. Visitors are not queued on this deployment.</p>
                  {activeLeaf === 'rooms' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Capacity note
                        <input className={inputClass} value={capacity} onChange={(event) => setCapacity(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Room status
                        <select className={inputClass} value={roomStatus} onChange={(event) => setRoomStatus(event.target.value)}>
                          <option value="recorded">recorded</option>
                          <option value="disabled">disabled</option>
                        </select>
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save room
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

      {activeLeaf === 'queue' ? (
        <Unsupported
          title="Live queue is not available"
          hint="No queue adapter is attached. Admit, drain, and visitor counts are not offered. Stored room notes can still be edited on Rooms or Settings."
        />
      ) : null}
    </CatalogDeskFrame>
  );
}

export default WaitingRoomConsole;
