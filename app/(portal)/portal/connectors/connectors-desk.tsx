'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { connectorHasCheckedIn, connectorOs, type ConnectorReplica } from '@/lib/portal/connector-inventory';
import { CONTACT } from '@/lib/contact';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { useLeafGatewayConfirm, withGatewayOptions, type GatewayTokens } from '@/components/portal/leaves/LeafGatewayConfirm';
import { DEFAULT_CONNECTOR_SERVICE, connectorServiceUrl, parseConnectorService } from '@/lib/tunnel/inventory';
import { browserTunnelUrl } from '@/lib/tunnel/publicOrigin';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';

const DESK_WORKFLOW_ID = 'connectors';

type TunnelCreateMeta = {
  id: string;
  name: string;
  status?: string;
  statusLabel?: string;
  hostname?: string;
  target?: string;
  publicUrl?: string;
  connectedAt?: string | null;
};

type DeskTunnel = {
  id: string;
  name?: string;
  protocol?: string;
  target?: string;
  lastSeenAt?: string | null;
  health?: string;
  publicUrl?: string;
  connector?: Record<string, unknown>;
  live?: { online?: boolean; replicas?: number };
  replicas?: ConnectorReplica[];
};

type ConnectorInfo = {
  host: string;
  port: number;
  steps: string[];
};

type Backend = {
  configured: boolean;
  reachable: boolean;
  dnsPublished?: boolean;
  relay?: boolean;
  title: string;
  detail: string;
};

function publishedUrl(name: string | undefined, url: string | undefined, origin = ''): string {
  if (name) return browserTunnelUrl(name, origin) || url || '';
  return url || '';
}

const HONESTY =
  'Connectors are VaultHost check-ins on this deployment. Named tunnels that have never checked in stay on the tunnels desk. Public HTTP uses /t/<name>/.';

export function ConnectorsDesk({ leaf = 'overview' }: { leaf?: string }) {
  const service = catalogServiceById('connectors');
  const leaves = service ? leavesForService(service) : [];
  const known = leaves.some((item) => item.id === leaf);
  const [namedTunnels, setNamedTunnels] = useState<TunnelCreateMeta[]>([]);
  const [deskRows, setDeskRows] = useState<DeskTunnel[]>([]);
  const [connector, setConnector] = useState<ConnectorInfo | null>(null);
  const [backend, setBackend] = useState<Backend>({ configured: false, reachable: false, title: 'VaultTunnel', detail: '' });
  const [tunnelApiOk, setTunnelApiOk] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState('http');
  const [target, setTarget] = useState(DEFAULT_CONNECTOR_SERVICE);
  const [deskOrigin, setDeskOrigin] = useState('');
  const [revealed, setRevealed] = useState('');
  const [createdId, setCreatedId] = useState('');
  const [createdName, setCreatedName] = useState('');
  const gateway = useLeafGatewayConfirm({ onSettled: () => void load({ silent: true }) });

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    const [tunnelRes, deskRes] = await Promise.all([
      fetch('/api/cloud/tunnel', { cache: 'no-store' }),
      fetch('/api/portal/tunnel-desk', { cache: 'no-store' }),
    ]);
    const tunnelJson = await tunnelRes.json().catch(() => null);
    const deskJson = await deskRes.json().catch(() => null);
    if (!deskRes.ok) {
      setDeskRows([]);
      setNamedTunnels([]);
      setError(apiErrorMessage(deskJson, 'Connector check-ins could not be loaded.'));
      setLoading(false);
      return;
    }
    const data = tunnelJson?.data || tunnelJson || {};
    setNamedTunnels(tunnelRes.ok && Array.isArray(data.tunnels) ? data.tunnels : []);
    setConnector(data.connector || null);
    setTunnelApiOk(tunnelRes.ok);
    setBackend({
      configured: Boolean(data.backend?.configured),
      reachable: Boolean(data.backend?.reachable),
      dnsPublished: Boolean(data.backend?.dnsPublished),
      relay: Boolean(data.backend?.relay),
      title: data.backend?.title || 'VaultTunnel',
      detail: data.backend?.detail || '',
    });
    setDeskRows(Array.isArray(deskJson?.data?.tunnels) ? deskJson.data.tunnels : []);
    setError(tunnelRes.ok ? '' : apiErrorMessage(tunnelJson, 'Named tunnel metadata could not be loaded.'));
    setLoading(false);
  }, []);

  const { live } = useDeskSync({ path: '/portal/connectors', onRemoteChange: () => void load({ silent: true }) });

  useEffect(() => {
    setDeskOrigin(window.location.origin);
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void load({ silent: true });
    }, 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  const namedById = useMemo(() => {
    const map = new Map<string, TunnelCreateMeta>();
    for (const row of namedTunnels) map.set(row.id, row);
    return map;
  }, [namedTunnels]);

  const connectors = useMemo(() => deskRows.filter((row) => connectorHasCheckedIn(row)), [deskRows]);
  const waiting = useMemo(() => deskRows.filter((row) => !connectorHasCheckedIn(row)), [deskRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return connectors;
    return connectors.filter((row) => {
      const named = namedById.get(row.id);
      return [row.name, named?.name, connectorServiceUrl(row.target || named?.target || ''), named?.target, row.health, connectorOs(row), row.publicUrl]
        .some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [connectors, namedById, search]);

  async function createConnector(tokens?: GatewayTokens, event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setNotice('');
    if (!parseConnectorService(target)) {
      setBusy(false);
      setError('Enter a local URL such as http://localhost:8080.');
      if (tokens) throw new Error('Enter a local URL such as http://localhost:8080.');
      return;
    }
    const res = await fetch('/api/cloud/tunnel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withGatewayOptions({ action: 'create_tunnel', name, protocol, target: target.trim() }, tokens)),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (gateway.capture(json, (next) => createConnector(next))) return;
    if (!res.ok) {
      const message = apiErrorMessage(json, 'The connector tunnel was not saved.');
      setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    const token = typeof json?.data?.token === 'string' ? json.data.token : '';
    const created = json?.data?.tunnel && typeof json.data.tunnel === 'object' ? json.data.tunnel as { id?: string; name?: string } : {};
    setRevealed(token);
    setCreatedId(typeof created.id === 'string' ? created.id : '');
    setCreatedName(typeof created.name === 'string' ? created.name : name);
    setNotice(token ? 'Copy the connector command now. It is not shown in full again. The connector appears here after check-in.' : 'Tunnel saved.');
    setName('');
    setTarget(DEFAULT_CONNECTOR_SERVICE);
    await load({ silent: true });
  }

  async function revoke(id: string, tokens?: GatewayTokens) {
    setBusy(true);
    const res = await fetch(`/api/cloud/tunnel?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withGatewayOptions({}, tokens)),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (gateway.capture(json, (next) => revoke(id, next))) return;
    if (!res.ok) {
      const message = apiErrorMessage(json, 'The connector tunnel was not revoked.');
      setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    await load({ silent: true });
  }

  if (!known) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the Connectors desk. Use the desk tabs to open a listed leaf." />;
  }

  const online = connectors.filter((row) => row.live?.online || row.health === 'Healthy').length;
  const replicaRows = deskRows.flatMap((row) =>
    (row.replicas || []).map((replica, index) => ({
      key: `${row.id}-${replica.hostname || replica.platform || index}`,
      tunnelName: row.name || namedById.get(row.id)?.name || row.id,
      hostname: replica.hostname || 'not reported',
      platform: replica.platform || connectorOs(row) || 'not reported',
      version: replica.version || 'not reported',
      connectedAt: replica.connectedAt || '',
    })),
  );

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Connectors"
        description={HONESTY}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Connectors' },
        ]}
        actions={
          <>
            <Link href="/portal/cloud/tunnels" className="console-btn">Open tunnels</Link>
            <ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>
          </>
        }
      />
      <ProviderStatusBanner
        connected={tunnelApiOk && (backend.configured || backend.relay === true)}
        provider="VaultHost connector"
        detail={backend.detail || HONESTY}
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Connectors" value={loading ? null : connectors.length} />
        <HonestMeter label="Checked in" value={loading ? null : online} />
        <HonestMeter label="Waiting" value={loading ? null : waiting.length} />
        <HonestMeter label="Ingress" value={backend.configured ? (backend.reachable ? 'Reachable' : 'Unreachable') : backend.relay ? 'Relay' : 'Not configured'} />
      </div>
      <ConsoleStatStrip
        items={[
          { label: 'Connectors', value: connectors.length },
          { label: 'Checked in', value: online, tone: online ? 'good' : undefined },
          { label: 'Waiting', value: waiting.length },
          { label: 'Ingress', value: backend.configured ? (backend.reachable ? 'Reachable' : 'Unreachable') : 'Not configured', tone: backend.reachable ? 'good' : 'warn' },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />
      {gateway.modal}
      <p className="text-xs text-text-muted-v4">{backend.detail || HONESTY} Help: {CONTACT.email.support}.</p>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {notice ? <p className="text-sm text-text-secondary-v4">{notice}</p> : null}
      {revealed ? (
        <div className="rounded border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          <p className="font-medium">Copy this token now</p>
          <code className="block break-all text-xs">{revealed}</code>
          {createdId ? (
            <div className="mt-3">
              <ConnectorSetup mode="tunnel" unit={`vh-tunnel-${createdName || 'tunnel'}`.slice(0, 60)} env={{ VH_TUNNEL: createdId, VH_TOKEN: revealed }} />
            </div>
          ) : null}
          <ConsoleBtn className="mt-2" onClick={() => setRevealed('')}>Dismiss</ConsoleBtn>
        </div>
      ) : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading connectors…</p> : null}

      {(leaf === 'overview' || leaf === 'settings' || leaf === 'install') && !loading ? (
        <form className="grid gap-3 md:grid-cols-3 rounded border border-hairline p-4" onSubmit={(event) => void createConnector(undefined, event)}>
          <label className="space-y-1 text-sm">
            <span>Name</span>
            <input className="w-full rounded border border-hairline bg-background px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="office-api" />
          </label>
          <label className="space-y-1 text-sm">
            <span>Local URL</span>
            <input className="w-full rounded border border-hairline bg-background px-3 py-2" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={DEFAULT_CONNECTOR_SERVICE} />
          </label>
          <label className="space-y-1 text-sm">
            <span>Protocol</span>
            <select className="w-full rounded border border-hairline bg-background px-3 py-2" value={protocol} onChange={(e) => setProtocol(e.target.value)}>
              <option value="http">http</option>
              <option value="https">https</option>
              <option value="tcp">tcp</option>
              <option value="udp">udp</option>
            </select>
          </label>
          <p className="md:col-span-3 text-[11px] text-text-muted-v4">Name the tunnel and local URL, then run one connector command. Default service: {DEFAULT_CONNECTOR_SERVICE}.</p>
          <div className="md:col-span-3">
            <ConsoleBtn variant="primary" type="submit" disabled={busy || !name.trim()}>Create connector tunnel</ConsoleBtn>
          </div>
        </form>
      ) : null}

      {leaf === 'settings' || leaf === 'install' ? (
        <div className="rounded border border-hairline p-4 text-sm text-text-secondary-v4 space-y-2">
          <p>Install the VaultHost connector on the origin machine. Token rotation and public hostnames stay on the tunnels desk.</p>
          {connector ? <p className="font-mono text-xs">Check-in host {connector.host}:{connector.port}</p> : null}
          <ol className="list-decimal pl-4 space-y-1 text-xs">
            {(connector?.steps || []).map((step) => <li key={step}>{step}</li>)}
          </ol>
          <Link href="/portal/cloud/tunnels/install" className="inline-flex text-xs underline">Open tunnel install runbook</Link>
        </div>
      ) : null}

      {leaf === 'replicas' && !loading ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Connector replicas</h2>
          <p className="text-xs text-text-muted-v4">Each replica is a vh-connect process that checked in for a named tunnel. Empty stays empty until a replica reports.</p>
          {replicaRows.length === 0 ? (
            <ConsoleEmpty title="No replicas" hint="Create a tunnel, install the connector, and wait for a replica check-in." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tunnel</th>
                    <th>Hostname</th>
                    <th>Platform</th>
                    <th>Version</th>
                    <th>Connected</th>
                  </tr>
                </thead>
                <tbody>
                  {replicaRows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <Link href="/portal/cloud/tunnels/connectors" className="row-link">{row.tunnelName}</Link>
                      </td>
                      <td className="font-mono text-xs">{row.hostname}</td>
                      <td>{row.platform}</td>
                      <td>{row.version}</td>
                      <td>{row.connectedAt || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {(leaf === 'health' || leaf === 'check-in') && !loading ? (
        <div className="rounded border border-hairline p-4 text-sm space-y-1">
          <p className="font-medium">{backend.title}</p>
          <p>Ingress configured: {backend.configured ? 'yes' : 'no'}</p>
          <p>Ingress reachable: {backend.reachable ? 'yes' : 'no'}</p>
          {connector ? <p className="font-mono text-xs">Check-in host {connector.host}:{connector.port}</p> : null}
        </div>
      ) : null}

      {!loading && leaf !== 'replicas' && leaf !== 'install' ? (
        <section className="space-y-2">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter connectors" />
          {filtered.length === 0 ? (
            <ConsoleEmpty title="No connectors" hint="Empty stays empty until a VaultHost connector checks in. Named tunnels without a check-in are listed below." />
          ) : (
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>OS</th>
                    <th>Health</th>
                    <th>Last seen</th>
                    <th>Check-in</th>
                    <th>Connector service</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const named = namedById.get(row.id);
                    const os = connectorOs(row);
                    const replica = (row.replicas || [])[0];
                    return (
                      <tr key={row.id}>
                        <td>
                          <Link href="/portal/cloud/tunnels" className="row-link">{row.name || named?.name || row.id}</Link>
                        </td>
                        <td>{os || 'not reported'}</td>
                        <td>{row.health || named?.statusLabel || named?.status || 'recorded'}</td>
                        <td>{row.lastSeenAt || '—'}</td>
                        <td>{replica?.connectedAt || (row.live?.online ? 'online now' : 'checked in')}</td>
                        <td className="font-mono text-xs">{publishedUrl(row.name || named?.name, row.publicUrl || named?.publicUrl, deskOrigin) || connectorServiceUrl(row.target || named?.target || '')}</td>
                        <td>
                          <ConsoleBtn variant="danger" disabled={busy} onClick={() => void revoke(row.id)}>Revoke</ConsoleBtn>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {!loading && waiting.length > 0 && (leaf === 'overview' || leaf === 'check-in') ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Named tunnels waiting for check-in</h2>
          <p className="text-xs text-text-muted-v4">These rows are saved tunnels. They are not connectors until the VaultHost agent reports last seen, OS, or a live replica.</p>
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Health</th>
                  <th>Connector service</th>
                </tr>
              </thead>
              <tbody>
                {waiting.map((row) => {
                  const named = namedById.get(row.id);
                  return (
                    <tr key={row.id}>
                      <td>{row.name || named?.name || row.id}</td>
                      <td>{row.health || 'Inactive'}</td>
                      <td className="font-mono text-xs">{connectorServiceUrl(row.target || named?.target || '')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
