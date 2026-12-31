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
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';

const KIND = 'ddos';
const PATH = '/portal/desk/ddos';

export function DdosConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Availability policies could not be loaded.',
    saveError: 'The availability policy request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createMode, setCreateMode] = useState('record');
  const [hostname, setHostname] = useState('');
  const [mode, setMode] = useState('record');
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
    setMode(meta(selected, 'mode') === 'detect' ? 'detect' : 'record');
    setStatusNote(meta(selected, 'statusNote') || 'recorded');
  }, [selected]);

  useEffect(() => {
    if (!selected || activeLeaf !== 'events') {
      if (activeLeaf !== 'events') desk.setEvents([]);
      return;
    }
    void desk.loadEvents(selected.id);
    // Reload events when the selected policy or leaf changes.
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
    if (!(await desk.create(safeName, { hostname: host || '', mode: createMode, statusNote: 'recorded' }))) return;
    setName('');
    setCreateHostname('');
    setCreateMode('record');
    desk.setNotice('Availability policy stored as inventory. Mitigation controls are not attached.');
  }

  async function saveFields() {
    if (!selected) return;
    const host = hostname.trim() ? sanitizeHostname(hostname) : hostname.trim() ? null : '';
    if (hostname.trim() && !host) {
      desk.setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    if (!(await desk.saveFields(selected.id, { hostname: host || '', mode, statusNote }))) return;
    desk.setNotice('Policy notes saved on this account. Attack inspection is not attached.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(action === 'disable' ? 'Policy disabled in inventory.' : 'Policy enabled in inventory.');
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete availability policy ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The availability policy was not deleted.')) {
      desk.setNotice('Availability policy deleted. Empty stays empty.');
    }
  }

  const createForm = (
    <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
      <label className="text-xs text-text-muted-v4">
        Name
        <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="office-api" />
      </label>
      <label className="text-xs text-text-muted-v4">
        Hostname
        <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
      </label>
      <label className="text-xs text-text-muted-v4">
        Mode note
        <select className={inputClass} value={createMode} onChange={(event) => setCreateMode(event.target.value)}>
          <option value="record">record</option>
          <option value="detect">detect</option>
        </select>
      </label>
      <div className="flex items-end">
        <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
          Record policy
        </ConsoleBtn>
      </div>
    </div>
  );

  const table = (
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
          meta(row, 'mode') || 'record',
          row.status,
        ],
      }))}
    />
  );

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="DDoS"
      description="Availability policy inventory for hostnames on this account. Mitigation and deploy controls are not available on this deployment."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="This desk stores labeled availability policy notes. Empty is not a live attack count of zero."
      provider="availability-notes"
      providerDetail="No mitigation adapter is attached. This desk stores labeled availability policy notes. Mitigate and deploy actions are not available."
      meters={[
        { label: 'Policies', value: desk.hasData ? desk.rows.length : null },
        { label: 'Mitigated attacks', value: null },
        { label: 'Peak rate', value: null },
        { label: 'Enabled', value: desk.hasData ? desk.rows.filter((row) => row.status !== 'disabled').length : null },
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
      {activeLeaf === 'overview' || activeLeaf === 'policies' ? createForm : null}

      {activeLeaf === 'overview' || activeLeaf === 'policies' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter availability policies" />
          {filtered.length === 0 ? (
            <ConsoleEmpty
              title="No availability policies"
              hint="Record a hostname policy note. Empty is not a live availability desk with zero attacks."
            />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              {table}
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-xs text-text-muted-v4">{selected.status} · inventory policy note</p>
                  {activeLeaf === 'policies' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      {activeLeaf === 'policies' ? (
                        <label className="block text-xs text-text-muted-v4">
                          Mode note
                          <select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}>
                            <option value="record">record</option>
                            <option value="detect">detect</option>
                          </select>
                        </label>
                      ) : null}
                      <label className="block text-xs text-text-muted-v4">
                        Status note
                        <input className={inputClass} value={statusNote} onChange={(event) => setStatusNote(event.target.value)} />
                      </label>
                      <p className="text-xs text-text-muted-v4">Detect is a stored note. Attack inspection and mitigation are not attached.</p>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        {activeLeaf === 'policies' ? 'Save policy notes' : 'Save settings'}
                      </ConsoleBtn>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'hostname') || 'No hostname'} · {meta(selected, 'mode') || 'record'}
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
              ) : (
                <ConsoleEmpty title="Select a policy" hint="Choose a stored policy to enable, disable, or delete." />
              )}
            </div>
          )}
        </>
      ) : null}

      {activeLeaf === 'events' ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Availability events</p>
          <p className="text-xs text-text-muted-v4">Desk writes appear here. Attack telemetry and mitigation history are not published.</p>
          {!selected ? (
            <ConsoleEmpty title="No policy selected" hint="Record a policy on Policies, then reopen Events to read desk writes." />
          ) : (
            <CatalogEventList
              events={desk.events}
              emptyTitle="No events yet"
              emptyHint="Desk writes appear here. Attack telemetry and mitigation history are not published."
            />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default DdosConsole;
