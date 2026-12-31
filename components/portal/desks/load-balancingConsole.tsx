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

const KIND = 'load-balancing';
const PATH = '/portal/desk/load-balancing';

function poolHosts(value: string) {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function LoadBalancingConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useNetworkDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Origin pools could not be loaded.',
    saveError: 'The origin pool request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createHostname, setCreateHostname] = useState('');
  const [createPool, setCreatePool] = useState('');
  const [createHealthPath, setCreateHealthPath] = useState('/health');
  const [hostname, setHostname] = useState('');
  const [pool, setPool] = useState('');
  const [healthPath, setHealthPath] = useState('/health');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'hostname')} ${meta(row, 'pool')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;
  const healthyCount = desk.rows.filter((row) => meta(row, 'lastProbeStatus') === 'healthy').length;
  const probed = desk.rows.some((row) => meta(row, 'lastProbeStatus'));

  useEffect(() => {
    if (!selected) return;
    setHostname(meta(selected, 'hostname'));
    setPool(meta(selected, 'pool'));
    setHealthPath(meta(selected, 'healthPath') || '/health');
  }, [selected]);

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      desk.setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const host = createHostname.trim() ? sanitizeHostname(createHostname) : null;
    if (!host) {
      desk.setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    if (!poolHosts(createPool).length) {
      desk.setError('Pool must list at least one origin hostname.');
      return;
    }
    if (!(await desk.create(safeName, { hostname: host, pool: createPool.trim(), healthPath: createHealthPath.trim() || '/health' }))) return;
    setName('');
    setCreateHostname('');
    setCreatePool('');
    setCreateHealthPath('/health');
    desk.setNotice('Origin pool stored. Health stays unpublished until Probe pool finishes.');
  }

  async function saveFields() {
    if (!selected) return;
    const host = hostname.trim() ? sanitizeHostname(hostname) : null;
    if (!host) {
      desk.setError('Hostname must be a public name such as app.example.com.');
      return;
    }
    if (!poolHosts(pool).length) {
      desk.setError('Pool must list at least one origin hostname.');
      return;
    }
    if (!(await desk.saveFields(selected.id, { hostname: host, pool: pool.trim(), healthPath: healthPath.trim() || '/health' }))) return;
    desk.setNotice('Pool route saved. Probe again if you need a fresh health reading.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(action === 'disable' ? 'Pool disabled in inventory. Public traffic is unchanged.' : 'Pool enabled in inventory.');
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete origin pool ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The origin pool was not deleted.')) desk.setNotice('Origin pool deleted. Empty stays empty.');
  }

  async function probe() {
    if (!selected) return;
    if (await desk.probe(selected.id)) desk.setNotice('Probe finished. Health is taken from HTTP checks of the saved origins only.');
  }

  async function pickOrigin() {
    if (!selected) return;
    const origin = await desk.pick(selected.id);
    if (origin != null) {
      desk.setNotice(origin ? `In-process picker named ${origin} on this deployment only.` : 'In-process picker finished.');
    }
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Load balancing"
      description="Origin pools and health paths. Public traffic is not shifted from this desk."
      groupHref="/portal/hub/networking"
      groupLabel="networking"
      honesty="Health is shown only after HTTP probes of the saved pool origins. An in-process picker can name the next origin on this deployment. Public traffic is not shifted."
      provider="origin-pool"
      providerDetail="This desk stores origin pools and runs HTTP probes. It does not terminate TLS or move public traffic."
      meters={[
        { label: 'Pools', value: desk.hasData ? desk.rows.length : null },
        { label: 'Healthy', value: desk.hasData && probed ? healthyCount : null },
        { label: 'Last pick', value: selected ? meta(selected, 'lastPickOrigin') || null : null },
        { label: 'Public shift', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'pools' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="app-pool" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Hostname
            <input className={inputClass} value={createHostname} onChange={(event) => setCreateHostname(event.target.value)} placeholder="app.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Pool
            <input className={inputClass} value={createPool} onChange={(event) => setCreatePool(event.target.value)} placeholder="origin-a.example.com,origin-b.example.com" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Health path
            <input className={inputClass} value={createHealthPath} onChange={(event) => setCreateHealthPath(event.target.value)} />
          </label>
          <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
            Save origin pool
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'pools' || activeLeaf === 'origins' || activeLeaf === 'routes' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter origin pools" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No origin pools" hint="Save a hostname, pool, and health path, then probe each origin. Empty is not a live health count of zero." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Hostname', 'Pool', 'Health']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'hostname') || '—',
                    meta(row, 'pool') || '—',
                    meta(row, 'lastProbeStatus') || 'Unavailable',
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'pools' || activeLeaf === 'origins' || activeLeaf === 'routes' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Hostname
                        <input className={inputClass} value={hostname} onChange={(event) => setHostname(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Pool
                        <input className={inputClass} value={pool} onChange={(event) => setPool(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Health path
                        <input className={inputClass} value={healthPath} onChange={(event) => setHealthPath(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        {activeLeaf === 'origins' ? 'Save origins' : activeLeaf === 'pools' ? 'Save pool' : activeLeaf === 'routes' ? 'Save route' : 'Save settings'}
                      </ConsoleBtn>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'hostname') || 'No hostname'} · health path {meta(selected, 'healthPath') || '/health'}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <ConsoleBtn disabled={desk.busy} onClick={() => void toggle()}>
                      {selected.status === 'disabled' ? 'Enable' : 'Disable'}
                    </ConsoleBtn>
                    <ConsoleBtn disabled={desk.busy} onClick={() => void pickOrigin()}>
                      Pick next origin
                    </ConsoleBtn>
                    <ConsoleBtn variant="danger" disabled={desk.busy} onClick={() => void remove()}>
                      Delete
                    </ConsoleBtn>
                  </div>
                  <p className="text-xs text-text-muted-v4">
                    This picker names the next pool origin on this deployment only. It does not terminate TLS or shift public traffic.
                  </p>
                  <HonestMeter label="Last in-process pick" value={meta(selected, 'lastPickOrigin') || null} />
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {activeLeaf === 'health' || activeLeaf === 'monitors' ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Pool health</p>
          <p className="text-xs text-text-muted-v4">Health is shown only after a real HTTP probe of the saved origins. A stored note is not treated as health.</p>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter origin pools" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No pool to probe" hint="Save an origin pool on Pools, then reopen Health or Monitors." />
          ) : (
            <CatalogRecordTable
              columns={['Name', 'Probe status', 'Last probe', 'Latency']}
              rows={filtered.map((row) => ({
                id: row.id,
                selected: row.id === selected?.id,
                cells: [
                  <button key={`${row.id}-health`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                    {row.name}
                  </button>,
                  meta(row, 'lastProbeStatus') || 'Unavailable',
                  meta(row, 'lastProbeAt') || 'Not checked',
                  meta(row, 'lastProbeLatencyMs') || '—',
                ],
              }))}
            />
          )}
          {selected ? (
            <div className="space-y-2 rounded border border-hairline p-3">
              <HonestMeter label="Probe status" value={meta(selected, 'lastProbeStatus') || null} />
              <HonestMeter label="Probe time" value={meta(selected, 'lastProbeAt') || null} />
              <HonestMeter label="Latency ms" value={meta(selected, 'lastProbeLatencyMs') || null} />
              <p className="text-xs text-text-muted-v4">{meta(selected, 'lastProbeDetail') || 'No probe has been recorded on this pool.'}</p>
              {meta(selected, 'lastProbeOrigins') ? (
                <p className="text-xs text-text-muted-v4">Origin results {meta(selected, 'lastProbeOrigins')}</p>
              ) : null}
              <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void probe()}>
                Probe pool
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Pool events</p>
          <CatalogEventList events={desk.events} emptyTitle="No pool events" emptyHint="Create, save, probe, pick, and delete writes appear here." />
        </div>
      ) : null}
    </CatalogDeskFrame>
  );
}

export default LoadBalancingConsole;
