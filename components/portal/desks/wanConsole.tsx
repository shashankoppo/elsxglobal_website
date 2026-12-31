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
import { sanitizeCatalogName } from '@/lib/catalog/names';

const KIND = 'wan';
const PATH = '/portal/desk/wan';

export function WanConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useNetworkDesk({
    kind: KIND,
    path: PATH,
    loadError: 'WAN sites could not be loaded.',
    saveError: 'The WAN site request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createSite, setCreateSite] = useState('');
  const [createCidr, setCreateCidr] = useState('');
  const [createRoutes, setCreateRoutes] = useState('');
  const [createHealth, setCreateHealth] = useState('');
  const [site, setSite] = useState('');
  const [cidr, setCidr] = useState('');
  const [routes, setRoutes] = useState('');
  const [healthTarget, setHealthTarget] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'site')} ${meta(row, 'cidr')} ${meta(row, 'routes')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;
  const healthyCount = desk.rows.filter((row) => meta(row, 'lastProbeStatus') === 'healthy').length;
  const probed = desk.rows.some((row) => meta(row, 'lastProbeStatus'));

  useEffect(() => {
    if (!selected) return;
    setSite(meta(selected, 'site'));
    setCidr(meta(selected, 'cidr'));
    setRoutes(meta(selected, 'routes'));
    setHealthTarget(meta(selected, 'healthTarget'));
  }, [selected]);

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      desk.setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    if (!createSite.trim() || !createCidr.trim()) {
      desk.setError('Site and CIDR are required.');
      return;
    }
    if (
      !(await desk.create(safeName, {
        site: createSite.trim(),
        cidr: createCidr.trim(),
        routes: createRoutes.trim(),
        healthTarget: createHealth.trim(),
      }))
    ) {
      return;
    }
    setName('');
    setCreateSite('');
    setCreateCidr('');
    setCreateRoutes('');
    setCreateHealth('');
    desk.setNotice('WAN site stored. Reachability stays unpublished until Probe site finishes.');
  }

  async function saveFields() {
    if (!selected) return;
    if (!site.trim() || !cidr.trim()) {
      desk.setError('Site and CIDR are required.');
      return;
    }
    if (!(await desk.saveFields(selected.id, { site: site.trim(), cidr: cidr.trim(), routes: routes.trim(), healthTarget: healthTarget.trim() }))) return;
    desk.setNotice('WAN notes saved. Private interconnect is not attached.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(action === 'disable' ? 'Site disabled in inventory.' : 'Site enabled in inventory.');
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete WAN site ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The WAN site was not deleted.')) desk.setNotice('WAN site deleted. Empty stays empty.');
  }

  async function probe() {
    if (!selected) return;
    if (await desk.probe(selected.id)) desk.setNotice('Probe finished. Reachability is taken from that DNS, HTTP, or TCP probe only.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="WAN"
      description="Site, CIDR, and route records. Private interconnect is not attached."
      groupHref="/portal/hub/networking"
      groupLabel="networking"
      honesty="Reachability is a DNS, HTTP, or TCP probe of the saved health target. This desk stores site notes. It does not attach a private circuit."
      provider="wan-record"
      providerDetail="Site, CIDR, and route records are saved on this account. Probe reads the saved health target only."
      meters={[
        { label: 'Sites', value: desk.hasData ? desk.rows.length : null },
        { label: 'Healthy', value: desk.hasData && probed ? healthyCount : null },
        { label: 'Private circuits', value: null },
        { label: 'Tunnel count', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'sites' || activeLeaf === 'routes' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-5">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="office-wan" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Site
            <input className={inputClass} value={createSite} onChange={(event) => setCreateSite(event.target.value)} placeholder="office" />
          </label>
          <label className="text-xs text-text-muted-v4">
            CIDR
            <input className={inputClass} value={createCidr} onChange={(event) => setCreateCidr(event.target.value)} placeholder="10.0.0.0/24" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Routes
            <input className={inputClass} value={createRoutes} onChange={(event) => setCreateRoutes(event.target.value)} placeholder="10.0.1.0/24" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Health target
            <input className={inputClass} value={createHealth} onChange={(event) => setCreateHealth(event.target.value)} placeholder="office.example.com" />
          </label>
          <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
            Save WAN site
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'sites' || activeLeaf === 'routes' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter WAN sites" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No WAN sites" hint="Save a site, CIDR, routes, and a public health target, then probe that target." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={activeLeaf === 'routes' ? ['Name', 'Site', 'Routes', 'Health'] : ['Name', 'Site', 'CIDR', 'Health']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells:
                    activeLeaf === 'routes'
                      ? [
                          <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                            {row.name}
                          </button>,
                          meta(row, 'site') || '—',
                          meta(row, 'routes') || '—',
                          meta(row, 'lastProbeStatus') || 'Unavailable',
                        ]
                      : [
                          <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                            {row.name}
                          </button>,
                          meta(row, 'site') || '—',
                          meta(row, 'cidr') || '—',
                          meta(row, 'lastProbeStatus') || 'Unavailable',
                        ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'routes' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Routes
                        <input className={inputClass} value={routes} onChange={(event) => setRoutes(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        Save routes
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {activeLeaf === 'sites' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Site
                        <input className={inputClass} value={site} onChange={(event) => setSite(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        CIDR
                        <input className={inputClass} value={cidr} onChange={(event) => setCidr(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Health target
                        <input className={inputClass} value={healthTarget} onChange={(event) => setHealthTarget(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        {activeLeaf === 'sites' ? 'Save site' : 'Save settings'}
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {activeLeaf === 'overview' ? (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'site') || 'No site'} · {meta(selected, 'cidr') || 'No CIDR'} · target {meta(selected, 'healthTarget') || 'none'}
                    </p>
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

      {activeLeaf === 'health' ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Site reachability</p>
          <p className="text-xs text-text-muted-v4">Reachability is a DNS, HTTP, or TCP probe of the saved health target. A stored note is not treated as health.</p>
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No site to probe" hint="Save a WAN site on Sites, then reopen Health." />
          ) : (
            <CatalogRecordTable
              columns={['Name', 'Health target', 'Probe status', 'Last probe']}
              rows={filtered.map((row) => ({
                id: row.id,
                selected: row.id === selected?.id,
                cells: [
                  <button key={`${row.id}-health`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                    {row.name}
                  </button>,
                  meta(row, 'healthTarget') || '—',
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
              <p className="text-xs text-text-muted-v4">{meta(selected, 'lastProbeDetail') || 'No probe has been recorded on this site.'}</p>
              <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void probe()}>
                Probe site
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <CatalogEventList events={desk.events} emptyTitle="No WAN events" emptyHint="Create, save, probe, and delete writes appear here." />
      ) : null}
    </CatalogDeskFrame>
  );
}

export default WanConsole;
