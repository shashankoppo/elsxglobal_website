'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { HonestMeter } from '@/components/portal/ProviderStatusBanner';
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

const KIND = 'turnstile';
const PATH = '/portal/desk/turnstile';

export function TurnstileConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useCatalogDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Challenge widgets could not be loaded.',
    saveError: 'The widget request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createWidgetMode, setCreateWidgetMode] = useState('managed');
  const [hostname, setHostname] = useState('');
  const [widgetMode, setWidgetMode] = useState('managed');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'siteKey')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setWidgetMode(meta(selected, 'widgetMode') || 'managed');
  }, [selected]);

  useEffect(() => {
    if (!selected || activeLeaf !== 'analytics') {
      if (activeLeaf !== 'analytics') desk.setEvents([]);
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
    if (!(await desk.create(safeName, { hostname: host || '', widgetMode: createWidgetMode }))) return;
    setName('');
    setCreateHostname('');
    setCreateWidgetMode('managed');
    desk.setNotice('Widget stored. A site key is issued on create. The secret is stored as a hash.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!(await desk.saveFields(selected.id, { hostname, widgetMode }))) return;
    desk.setNotice('Widget fields saved. Site key stays as issued.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(`Widget ${action}d.`);
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete widget ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The widget was not deleted.')) desk.setNotice('Widget deleted. Empty stays empty.');
  }

  const table = (
    <CatalogRecordTable
      columns={['Name', 'Hostname', 'Site key', 'Status']}
      rows={filtered.map((row) => ({
        id: row.id,
        selected: row.id === selected?.id,
        cells: [
          <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
            {row.name}
          </button>,
          meta(row, 'hostname') || '—',
          <span key={`${row.id}-key`} className="font-mono text-xs">
            {meta(row, 'siteKey') || 'Issued on create'}
          </span>,
          row.status,
        ],
      }))}
    />
  );

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Turnstile"
      description="Challenge widget records. A site key is issued on create. Challenge counts stay unpublished."
      groupHref="/portal/hub/security"
      groupLabel="security"
      honesty="Widgets store hostname, mode, and an issued site key on this account. Challenge pass rates stay unpublished."
      provider="challenge-widget"
      providerDetail="No challenge adapter is attached. Widgets store hostname, mode, and an issued site key on this account."
      meters={[
        { label: 'Widgets', value: desk.hasData ? desk.rows.length : null },
        { label: 'Challenges solved', value: null },
        { label: 'Challenges failed', value: null },
        { label: 'Pass rate', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'widgets' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="login-widget" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Widget mode
            <select className={inputClass} value={createWidgetMode} onChange={(event) => setCreateWidgetMode(event.target.value)}>
              <option value="managed">managed</option>
              <option value="non-interactive">non-interactive</option>
            </select>
          </label>
          <div className="flex items-end">
            <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
              Record widget
            </ConsoleBtn>
          </div>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'widgets' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter widgets" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No widgets" hint="Record a challenge widget. Empty is not a live challenge count with a zero pass rate." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              {table}
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-xs font-mono text-text-muted-v4">Site key {meta(selected, 'siteKey') || 'not issued'}</p>
                  <p className="text-xs text-text-muted-v4">Secret stays hashed. It is not shown after create.</p>
                  {activeLeaf === 'widgets' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Widget mode
                        <select className={inputClass} value={widgetMode} onChange={(event) => setWidgetMode(event.target.value)}>
                          <option value="managed">managed</option>
                          <option value="non-interactive">non-interactive</option>
                        </select>
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save widget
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
        <div className="space-y-2">
          <p className="text-sm font-medium">Widget events</p>
          <HonestMeter label="Challenge analytics" value={null} />
          {!selected ? (
            <ConsoleEmpty title="No widget selected" hint="Record a widget on Widgets, then reopen Analytics." />
          ) : (
            <CatalogEventList
              events={desk.events}
              emptyTitle="No events yet"
              emptyHint="Desk writes appear here. Challenge counts stay unpublished."
            />
          )}
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default TurnstileConsole;
