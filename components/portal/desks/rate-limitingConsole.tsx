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

const KIND = 'rate-limiting';
const PATH = '/portal/desk/rate-limiting';
type LimitAction = 'record' | 'challenge' | 'block';

export function RateLimitingConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Rate-limit rules could not be loaded.',
    saveError: 'The rate-limit request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createThreshold, setCreateThreshold] = useState('100');
  const [createWindowNote, setCreateWindowNote] = useState('60s');
  const [createLimitAction, setCreateLimitAction] = useState<LimitAction>('record');
  const [threshold, setThreshold] = useState('100');
  const [windowNote, setWindowNote] = useState('60s');
  const [limitAction, setLimitAction] = useState<LimitAction>('record');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'threshold')} ${meta(row, 'limitAction')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setThreshold(meta(selected, 'threshold') || '100');
    setWindowNote(meta(selected, 'window') || '60s');
    const action = meta(selected, 'limitAction');
    setLimitAction(action === 'challenge' || action === 'block' ? action : 'record');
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
    if (!(await desk.create(safeName, { threshold: createThreshold, window: createWindowNote, limitAction: createLimitAction }))) return;
    setName('');
    setCreateThreshold('100');
    setCreateWindowNote('60s');
    setCreateLimitAction('record');
    desk.setNotice('Rate-limit rule stored. Threshold and action are inventory fields on this account.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { threshold, window: windowNote, limitAction }))) return;
    desk.setNotice('Rule fields saved. Enforcement counts stay unpublished.');
  }

  async function setAction(next: LimitAction) {
    if (!selected) return;
    if (await desk.saveFields(selected.id, { limitAction: next })) {
      desk.setNotice(`Action saved as ${next}. This desk stores intent. Live drop counts stay unpublished.`);
    }
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Rule ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete rate-limit rule ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The rate-limit rule was not deleted.')) {
      desk.setNotice('Rate-limit rule deleted. Empty stays empty.');
    }
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Rate limiting"
      description="Rate-limit rule records. Threshold and action are stored on this account."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="No request limiter is attached. Threshold, window, and action are stored on this account. Drop counts stay unpublished."
      provider="rate-limit-notes"
      providerDetail="No request limiter is attached. This desk stores threshold, window, and action on this account."
      meters={[
        { label: 'Rules', value: desk.hasData ? desk.rows.length : null },
        { label: 'Requests limited', value: null },
        { label: 'Challenges', value: null },
        { label: 'Blocks', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'rules' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="login-limit" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Threshold
            <input className={inputClass} value={createThreshold} onChange={(event) => setCreateThreshold(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Window
            <input className={inputClass} value={createWindowNote} onChange={(event) => setCreateWindowNote(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Action
            <select className={inputClass} value={createLimitAction} onChange={(event) => setCreateLimitAction(event.target.value as LimitAction)}>
              <option value="record">record</option>
              <option value="challenge">challenge</option>
              <option value="block">block</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record rule
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'rules' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter rate-limit rules" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No rate-limit rules" hint="Record a threshold and action. Empty is not a live limiter with zero blocks." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Threshold', 'Action', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'threshold') || '—',
                    meta(row, 'limitAction') || 'record',
                    row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'rules' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Threshold
                        <input className={inputClass} value={threshold} onChange={(event) => setThreshold(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Window
                        <input className={inputClass} value={windowNote} onChange={(event) => setWindowNote(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Action
                        <select className={inputClass} value={limitAction} onChange={(event) => setLimitAction(event.target.value as LimitAction)}>
                          <option value="record">record</option>
                          <option value="challenge">challenge</option>
                          <option value="block">block</option>
                        </select>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                          Save rule
                        </ConsoleBtn>
                        {activeLeaf === 'rules' ? (
                          <>
                            <ConsoleBtn disabled={desk.busy || meta(selected, 'limitAction') === 'record'} onClick={() => void setAction('record')}>
                              Record
                            </ConsoleBtn>
                            <ConsoleBtn disabled={desk.busy || meta(selected, 'limitAction') === 'challenge'} onClick={() => void setAction('challenge')}>
                              Challenge
                            </ConsoleBtn>
                            <ConsoleBtn disabled={desk.busy || meta(selected, 'limitAction') === 'block'} onClick={() => void setAction('block')}>
                              Block
                            </ConsoleBtn>
                          </>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      Threshold {meta(selected, 'threshold') || '—'} · {meta(selected, 'window') || '60s'} · {meta(selected, 'limitAction') || 'record'}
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
          <p className="text-sm font-medium">Limit events</p>
          {!selected ? (
            <ConsoleEmpty title="No rule selected" hint="Record a rule on Rules, then reopen Events." />
          ) : (
            <CatalogEventList
              events={desk.events}
              emptyTitle="No events yet"
              emptyHint="Desk writes appear here. Limited-request counts stay unpublished."
            />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default RateLimitingConsole;
