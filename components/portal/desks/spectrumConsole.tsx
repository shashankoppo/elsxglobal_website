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

const KIND = 'spectrum';
const PATH = '/portal/desk/spectrum';

export function SpectrumConsole({ leaf }: { leaf?: string } = {}) {
  const pathname = usePathname() || PATH;
  const activeLeaf = activeCatalogLeaf(KIND, leaf, pathname);
  const desk = useNetworkDesk({
    kind: KIND,
    path: PATH,
    loadError: 'Spectrum apps could not be loaded.',
    saveError: 'The Spectrum app request was not saved.',
  });
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [createProtocol, setCreateProtocol] = useState('tcp');
  const [createPort, setCreatePort] = useState('443');
  const [createOrigin, setCreateOrigin] = useState('');
  const [protocol, setProtocol] = useState('tcp');
  const [port, setPort] = useState('443');
  const [origin, setOrigin] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return desk.rows;
    return desk.rows.filter((row) => `${row.name} ${row.status} ${meta(row, 'protocol')} ${meta(row, 'origin')} ${meta(row, 'port')}`.toLowerCase().includes(q));
  }, [desk.rows, search]);
  const selected = filtered.find((row) => row.id === desk.selectedId) || filtered[0] || null;
  const healthyCount = desk.rows.filter((row) => meta(row, 'lastProbeStatus') === 'healthy').length;
  const probed = desk.rows.some((row) => meta(row, 'lastProbeStatus'));

  useEffect(() => {
    if (!selected) return;
    setProtocol(meta(selected, 'protocol') === 'udp' ? 'udp' : 'tcp');
    setPort(meta(selected, 'port') || '443');
    setOrigin(meta(selected, 'origin'));
  }, [selected]);

  function readOriginPort(nextProtocol: string, nextPort: string, nextOrigin: string) {
    if (nextProtocol !== 'tcp' && nextProtocol !== 'udp') {
      desk.setError('Protocol must be tcp or udp.');
      return null;
    }
    const portNum = Number(nextPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      desk.setError('Port must be a whole number from 1 to 65535.');
      return null;
    }
    if (!nextOrigin.trim()) {
      desk.setError('Origin must be host or host:port.');
      return null;
    }
    return { protocol: nextProtocol, port: String(portNum), origin: nextOrigin.trim() };
  }

  async function create() {
    const safeName = sanitizeCatalogName(name);
    if (!safeName) {
      desk.setError('Name must be 2–63 characters of letters, numbers, or hyphens.');
      return;
    }
    const fields = readOriginPort(createProtocol, createPort, createOrigin);
    if (!fields) return;
    if (!(await desk.create(safeName, fields))) return;
    setName('');
    setCreateOrigin('');
    desk.setNotice('Spectrum app stored. Health stays unpublished until Probe origin port finishes.');
  }

  async function saveFields() {
    if (!selected) return;
    const fields = readOriginPort(protocol, port, origin);
    if (!fields) return;
    if (!(await desk.saveFields(selected.id, fields))) return;
    desk.setNotice('Spectrum route saved. Probe again if you need a fresh TCP reading.');
  }

  async function toggle() {
    if (!selected) return;
    const action = await desk.toggle(selected);
    if (action) desk.setNotice(action === 'disable' ? 'App disabled in inventory. Public TCP traffic is unchanged.' : 'App enabled in inventory.');
  }

  async function remove() {
    if (!selected) return;
    if (!window.confirm(`Delete Spectrum app ${selected.name}?`)) return;
    if (await desk.remove(selected.id, 'The Spectrum app was not deleted.')) desk.setNotice('Spectrum app deleted. Empty stays empty.');
  }

  async function probe() {
    if (!selected) return;
    if (await desk.probe(selected.id)) desk.setNotice('Probe finished. Health is taken from a TCP connect to the origin port only.');
  }

  return (
    <CatalogDeskFrame
      kind={KIND}
      leaf={activeLeaf}
      title="Spectrum"
      description="TCP or UDP application records. This desk stores port and origin. It does not proxy public TCP or UDP."
      groupHref="/portal/hub/networking"
      groupLabel="networking"
      honesty="Health is a TCP connect to the origin port from this deployment. Public application traffic is not proxied here."
      provider="spectrum-record"
      providerDetail="This desk stores protocol, port, and origin, then probes the origin port from this deployment."
      meters={[
        { label: 'Apps', value: desk.hasData ? desk.rows.length : null },
        { label: 'Healthy', value: desk.hasData && probed ? healthyCount : null },
        { label: 'TCP proxy', value: null },
        { label: 'UDP proxy', value: null },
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
      {activeLeaf === 'overview' || activeLeaf === 'applications' ? (
        <div className="grid gap-2 rounded border border-hairline p-3 md:grid-cols-4">
          <label className="text-xs text-text-muted-v4">
            Name
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="game-tcp" />
          </label>
          <label className="text-xs text-text-muted-v4">
            Protocol
            <select className={inputClass} value={createProtocol} onChange={(event) => setCreateProtocol(event.target.value)}>
              <option value="tcp">tcp</option>
              <option value="udp">udp</option>
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">
            Port
            <input className={inputClass} value={createPort} onChange={(event) => setCreatePort(event.target.value)} />
          </label>
          <label className="text-xs text-text-muted-v4">
            Origin
            <input className={inputClass} value={createOrigin} onChange={(event) => setCreateOrigin(event.target.value)} placeholder="origin.example.com:443" />
          </label>
          <ConsoleBtn variant="primary" disabled={desk.busy || !name.trim()} onClick={() => void create()}>
            Save Spectrum app
          </ConsoleBtn>
        </div>
      ) : null}

      {activeLeaf === 'overview' || activeLeaf === 'applications' || activeLeaf === 'origins' || activeLeaf === 'settings' ? (
        <>
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter Spectrum apps" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No Spectrum apps" hint="Save protocol, port, and origin, then probe the origin port. Empty is not a live proxy with zero sessions." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,22rem)]">
              <CatalogRecordTable
                columns={['Name', 'Protocol', 'Port', 'Origin', 'Health']}
                rows={filtered.map((row) => ({
                  id: row.id,
                  selected: row.id === selected?.id,
                  cells: [
                    <button key={`${row.id}-name`} type="button" className="font-medium" onClick={() => desk.setSelectedId(row.id)}>
                      {row.name}
                    </button>,
                    meta(row, 'protocol') || 'tcp',
                    meta(row, 'port') || '—',
                    meta(row, 'origin') || '—',
                    meta(row, 'lastProbeStatus') || 'Unavailable',
                  ],
                }))}
              />
              {selected ? (
                <div className="space-y-2 rounded border border-hairline p-3">
                  <p className="text-sm font-medium">{selected.name}</p>
                  {activeLeaf === 'applications' || activeLeaf === 'origins' || activeLeaf === 'settings' ? (
                    <>
                      <label className="block text-xs text-text-muted-v4">
                        Protocol
                        <select className={inputClass} value={protocol} onChange={(event) => setProtocol(event.target.value)}>
                          <option value="tcp">tcp</option>
                          <option value="udp">udp</option>
                        </select>
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Port
                        <input className={inputClass} value={port} onChange={(event) => setPort(event.target.value)} />
                      </label>
                      <label className="block text-xs text-text-muted-v4">
                        Origin
                        <input className={inputClass} value={origin} onChange={(event) => setOrigin(event.target.value)} />
                      </label>
                      <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void saveFields()}>
                        {activeLeaf === 'origins' ? 'Save origin' : activeLeaf === 'applications' ? 'Save application' : 'Save settings'}
                      </ConsoleBtn>
                    </>
                  ) : (
                    <p className="text-xs text-text-muted-v4">
                      {meta(selected, 'protocol') || 'tcp'} · {meta(selected, 'origin') || 'No origin'}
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
          <p className="text-sm font-medium">Origin port health</p>
          <p className="text-xs text-text-muted-v4">Health is a TCP connect to the saved origin port. UDP reachability is not claimed from that probe.</p>
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No app to probe" hint="Save a Spectrum app on Applications, then reopen Health." />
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
              <p className="text-xs text-text-muted-v4">{meta(selected, 'lastProbeDetail') || 'No probe has been recorded on this app.'}</p>
              <ConsoleBtn variant="primary" disabled={desk.busy} onClick={() => void probe()}>
                Probe origin port
              </ConsoleBtn>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeLeaf === 'settings' ? (
        <CatalogEventList events={desk.events} emptyTitle="No Spectrum events" emptyHint="Create, save, probe, and delete writes appear here." />
      ) : null}
    </CatalogDeskFrame>
  );
}

export default SpectrumConsole;
