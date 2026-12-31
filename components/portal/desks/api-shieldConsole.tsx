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

const KIND = 'api-shield';
const PATH = '/portal/desk/api-shield';

export function ApiShieldConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'API schemas could not be loaded.',
    saveError: 'The API schema request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createSchema, setCreateSchema] = useState('');
  const [createEndpoints, setCreateEndpoints] = useState('');
  const [hostname, setHostname] = useState('');
  const [schema, setSchema] = useState('');
  const [endpoints, setEndpoints] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'endpoints')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setSchema(meta(selected, 'schema'));
    setEndpoints(meta(selected, 'endpoints'));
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
      desk.setError('Hostname must be a public name such as api.example.com.');
      return;
    }
    if (!(await desk.create(safeName, { hostname: host || '', schema: createSchema, endpoints: createEndpoints }))) return;
    setName('');
    setCreateHostname('');
    setCreateSchema('');
    setCreateEndpoints('');
    desk.setNotice('API schema stored. Endpoint counts stay as stored notes.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, schema, endpoints }))) return;
    desk.setNotice('Schema fields saved. No live schema validator ran.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Schema ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete API schema ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The API schema was not deleted.')) desk.setNotice('API schema deleted. Empty stays empty.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="API Shield"
      description="API schema and endpoint records. Endpoint counts stay as stored notes."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="No API schema validator is attached. Schema text and endpoint notes are stored on this account."
      provider="api-schema"
      providerDetail="No API schema validator is attached. This desk stores schema text and endpoint notes on this account."
      meters={[
        { label: 'Schemas', value: desk.hasData ? desk.rows.length : null },
        { label: 'Discovered endpoints', value: null },
        { label: 'Schema violations', value: null },
        { label: 'Blocked requests', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'endpoints' || activeLeaf === 'schema' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-2">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="checkout-api" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="api.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4 md:col-span-2">
            Schema
            <textarea className={areaClass} value={createSchema} onChange={(event) => setCreateSchema(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Endpoints note
            <input className={inputClass} value={createEndpoints} onChange={(event) => setCreateEndpoints(event.target.value)} />
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record schema
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'endpoints' || activeLeaf === 'schema' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter API schemas" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No API schemas" hint="Record a hostname schema. Empty is not a live schema desk with zero violations." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Endpoints note', 'Status']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'hostname') || '—',
                    meta(row, 'endpoints') || '—',
                    row.status,
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'schema' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Schema
                        <textarea className={areaClass} value={schema} onChange={(event) => setSchema(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save schema
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {activeLeaf === 'endpoints' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Endpoints note
                        <input className={inputClass} value={endpoints} onChange={(event) => setEndpoints(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save endpoints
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
          <p className="text-sm font-medium">API events</p>
          {!selected ? (
            <ConsoleEmpty title="No schema selected" hint="Record a schema on Endpoints, then reopen Events." />
          ) : (
            <CatalogEventList
              events={desk.events}
              emptyTitle="No events yet"
              emptyHint="Desk writes appear here. Schema violation counts stay unpublished."
            />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default ApiShieldConsole;
