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
import { catalogMeta as meta } from '@/hooks/use-catalog-desk';
import { useNetworkDesk } from '@/hooks/use-network-desk';
import { sanitizeCatalogName, sanitizeHostname } from '@/lib/catalog/names';

const KIND = 'network-routes';
const PATH = '/portal/desk/network-routes';

export function NetworkRoutesConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useNetworkDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Published routes could not be loaded.',
    saveError: 'The route request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createPath, setCreatePath] = useState('/api');
  const [createOrigin, setCreateOrigin] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [pathValue, setPathValue] = useState('/api');
  const [origin, setOrigin] = useState('');
  const [hostname, setHostname] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'path')} ${meta(row, 'origin')} ${meta(row, 'hostname')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;
  const healthyCount = desk.rows.filter((row) => meta(row, 'lastProbeStatus') === 'healthy').length;
  const probed = desk.rows.some((row) => meta(row, 'lastProbeStatus'));

  useEffect(() => {
    if (!selected) return;
    setPathValue(meta(selected, 'path') || '/');
    setOrigin(meta(selected, 'origin'));
    setHostname(meta(selected, 'hostname'));
  }, [selected]);

  function readRoute(nextPath: string, nextOrigin: string, nextHostname: string) {
    const path = nextPath.trim();
    if (!path.startsWith('/')) {
      desk.setError('Path must start with /.');
      return null;
    }
    if (!nextOrigin.trim()) {
      desk.setError('Origin is required.');
      return null;
    }
    const host = nextHostname.trim() ? sanitizeHostname(nextHostname) : '';
    if (nextHostname.trim() && !host) {
      desk.setError('Hostname must be a public name such as app.example.com, or left blank.');
      return null;
    }
    return { path, origin: nextOrigin.trim(), hostname: host || '' };
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      desk.setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const fields = readRoute(createPath, createOrigin, createHostname);
    if (!fields) return;
    if (!(await desk.create(safeName, fields))) return;
    setName('');
    setCreateOrigin('');
    setCreateHostname('');
    setCreatePath('/api');
    desk.setNotice('Route stored. Reachability stays unpublished until Probe origin finishes.');
  }

  async function saveFields() {
    if (!selected) return;
    const fields = readRoute(pathValue, origin, hostname);
    if (!fields) return;
    if (!(await desk.saveFields(selected.id, fields))) return;
    desk.setNotice('Route saved. Probe again if you need a fresh origin reading.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(action === 'disable' ? 'Route disabled in inventory. Public routing is unchanged.' : 'Route enabled in inventory.');
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete route ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The route was not deleted.')) desk.setNotice('Route deleted. Empty stays empty.');
  }

  async function probe() {
    if (!selected) return;
    if (await desk.probe(selected.id)) desk.setNotice('Probe finished. Reachability is taken from a probe of the saved origin only.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Routes"
      description="Published path routes for VaultHost tunnels and origins. This desk stores path notes. It does not install a private router."
      groupHref="/portal/hub/networking"
      groupLabel="networking"
      honesty="Reachability is a probe of the saved origin. Route records do not change public packet forwarding."
      provider="route-record"
      providerDetail="Path, origin, and hostname are saved on this account. Probe reads the saved origin only."
      meters={[
        { label: 'Routes', value: desk.hasData ? desk.rows.length : null },
        { label: 'Healthy', value: desk.hasData && probed ? healthyCount : null },
        { label: 'Forwarded packets', value: null },
        { label: 'Private routers', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'routes' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="api-route" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Path
            <input className={inputClass} value={createPath} onChange={(event) => setCreatePath(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Origin
            <input className={inputClass} value={createOrigin} onChange={(event) => setCreateOrigin(event.target.value)} placeholder="origin.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
            Save route
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'routes' || activeLeaf === 'origins' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter routes" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No routes" hint="Save a path, origin, and hostname, then probe the origin. Empty is not a live router with zero hops." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Path', 'Origin', 'Hostname', 'Health']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'path') || '—',
                    meta(row, 'origin') || '—',
                    meta(row, 'hostname') || '—',
                    meta(row, 'lastProbeStatus') || 'Unavailable',
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'routes' || activeLeaf === 'origins' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Path
                        <input className={inputClass} value={pathValue} onChange={(event) => setPathValue(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Origin
                        <input className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        {activeLeaf === 'origins' ? 'Save origin' : activeLeaf === 'routes' ? 'Save route' : 'Save settings'}
                      </ConsoleBtn>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'path') || '/'} → {meta(selected, 'origin') || 'No origin'}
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

      {activeLeaf === 'health' ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Origin reachability</p>
          <p className="text-xs text-text-muted-v4">Health is shown only after a real probe of the saved origin.</p>
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No route to probe" hint="Save a route on Routes, then reopen Health." />
          ) : (
            <CatalogRecordTable
              columns={['Name', 'Origin', 'Probe status', 'Last probe']}
              rows={filtered.map((row) => ({
                id: row.id,
                selected: row.id === selected?.id,
                cells: [
                  <button key={`${row.id}-health`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                    {row.name}
                  </button>,
                  meta(row, 'origin') || '—',
                  meta(row, 'lastProbeStatus') || 'Unavailable',
                  meta(row, 'lastProbeAt') || 'Not checked',
                ],
              }))}
            />
          )}
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <HonestMeter label="Probe status" value={meta(selected, 'lastProbeStatus') || null} />
              <HonestMeter label="Probe time" value={meta(selected, 'lastProbeAt') || null} />
              <HonestMeter label="Latency ms" value={meta(selected, 'lastProbeLatencyMs') || null} />
              <p className="text-xs text-text-muted-v4">{meta(selected, 'lastProbeDetail') || 'No probe has been recorded on this route.'}</p>
              <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void probe()}>
                Probe origin
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <CatalogEventList events={desk.events} emptyTitle="No route events" emptyHint="Create, save, probe, and delete writes appear here." />
      ) : null}
    </CatalogDeskFrame>
  );
}

export default NetworkRoutesConsole;
