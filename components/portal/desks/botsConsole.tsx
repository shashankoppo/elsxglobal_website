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

const KIND = 'bots';
const PATH = '/portal/desk/bots';

export function BotsConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Bot policies could not be loaded.',
    saveError: 'The bot policy request was not saved.',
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
    setMode(meta(selected, 'mode') || 'record');
    setStatusNote(meta(selected, 'statusNote') || 'recorded');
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
    if (!(await desk.create(safeName, { hostname: host || '', mode: createMode, statusNote: 'recorded' }))) return;
    setName('');
    setCreateHostname('');
    setCreateMode('record');
    desk.setNotice('Bot policy stored. Scores stay unpublished until a writer records them.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, mode, statusNote }))) return;
    desk.setNotice('Bot policy fields saved.');
  }

  async function setModeAction(next: 'record' | 'challenge') {
    if (!selected) return;
    if (await desk.saveFields(selected.id, { mode: next })) desk.setNotice(`Mode saved as ${next}. Bot scores stay unpublished.`);
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Policy ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete bot policy ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The bot policy was not deleted.')) desk.setNotice('Bot policy deleted. Empty stays empty.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Bot management"
      description="Bot policy records. Scores stay empty until you store them."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="No bot-score adapter is attached. Record or challenge is stored intent on this account."
      provider="bot-score"
      providerDetail="No bot-score adapter is attached. This desk stores record or challenge intent on this account."
      meters={[
        { label: 'Policies', value: desk.hasData ? desk.rows.length : null },
        { label: 'Bot score', value: null },
        { label: 'Challenges issued', value: null },
        { label: 'Blocked bots', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'policies' ? (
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
            Mode
            <select className={inputClass} value={createMode} onChange={(event) => setCreateMode(event.target.value)}>
              <option value="record">record</option>
              <option value="challenge">challenge</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record policy
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'policies' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter bot policies" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No bot policies" hint="Record a hostname policy. Empty is not a live bot score of zero." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Mode', 'Status']}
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
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'policies' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Mode
                        <select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}>
                          <option value="record">record</option>
                          <option value="challenge">challenge</option>
                        </select>
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Status note
                        <input className={inputClass} value={statusNote} onChange={(event) => setStatusNote(event.target.value)} />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                          Save policy
                        </ConsoleBtn>
                        {activeLeaf === 'policies' ? (
                          <>
                            <ConsoleBtn disabled={desk.busy || meta(selected, 'mode') === 'record'} onClick={() => void setModeAction('record')}>
                              Record
                            </ConsoleBtn>
                            <ConsoleBtn disabled={desk.busy || meta(selected, 'mode') === 'challenge'} onClick={() => void setModeAction('challenge')}>
                              Challenge
                            </ConsoleBtn>
                          </>
                        ) : null}
                      </div>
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
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {activeLeaf === 'events' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Bot events</p>
          {!selected ? (
            <ConsoleEmpty title="No policy selected" hint="Record a policy on Policies, then reopen Events." />
          ) : (
            <CatalogEventList events={desk.events} emptyTitle="No events yet" emptyHint="Desk writes appear here. Bot scores stay unpublished." />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default BotsConsole;
