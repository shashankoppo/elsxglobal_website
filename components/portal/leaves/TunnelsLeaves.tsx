'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { TunnelDetail, type TunnelDetailTab } from '@/components/console/TunnelDetail';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import type { GatewayTokens } from '@/components/portal/leaves/LeafGatewayConfirm';
import { DEFAULT_CONNECTOR_SERVICE, connectorServiceUrl, parseConnectorService } from '@/lib/tunnel/inventory';
import { browserTunnelUrl } from '@/lib/tunnel/publicOrigin';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';

const HONESTY = 'Named tunnels check in through the VaultHost connector on this deployment. Public HTTP uses /t/<name>/. A customer hostname carries traffic after its DNS points here.';

function publishedUrl(row: Record<string, unknown>, origin = ''): string {
  const protocol = text(row.protocol, 'http');
  if (protocol === 'tcp' || protocol === 'udp') return text(row.publicUrl);
  return browserTunnelUrl(text(row.name), origin) || text(row.publicUrl);
}

function detailTab(leaf: string): TunnelDetailTab {
  if (leaf === 'hostnames' || leaf === 'routes') return 'hostnames';
  if (leaf === 'private') return 'private';
  if (leaf === 'connectors') return 'connectors';
  if (leaf === 'access') return 'access';
  if (leaf === 'install') return 'setup';
  if (leaf === 'logs') return 'activity';
  if (leaf === 'settings') return 'overview';
  return 'overview';
}

export function TunnelsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/tunnels', '/api/cloud/tunnel');
  const payload = dataOf(state.payload);
  const tunnels = asList(payload.tunnels);
  const connector = payload.connector && typeof payload.connector === 'object' ? (payload.connector as Record<string, unknown>) : {};
  const backend = payload.backend && typeof payload.backend === 'object' ? (payload.backend as Record<string, unknown>) : {};
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState('http');
  const [target, setTarget] = useState(DEFAULT_CONNECTOR_SERVICE);
  const [deskOrigin, setDeskOrigin] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [frpc, setFrpc] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });
  useEffect(() => setDeskOrigin(window.location.origin), []);

  const filtered = useMemo(
    () => tunnels.filter((row) => matchesQuery(`${text(row.name)} ${text(row.hostname)} ${connectorServiceUrl(text(row.target), Number(row.localPort) || null)} ${text(row.status)}`, search)),
    [tunnels, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const online = tunnels.filter((row) => text(row.status) === 'online').length;
  const connected = Boolean(backend.configured) || backend.relay === true;
  const canCreate = payload.canCreate !== false;
  const canOperate = !selected || selected.canOperate !== false;
  const tab = detailTab(leaf);

  async function loadTunnel(id: string) {
    const result = await getJson(`/api/cloud/tunnel?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setFrpc(text(next.frpcConfig));
  }

  async function createTunnel(tokens?: GatewayTokens) {
    if (!parseConnectorService(target)) {
      state.setError('Enter a local URL such as http://localhost:8080.');
      if (tokens) throw new Error('Enter a local URL such as http://localhost:8080.');
      return;
    }
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/tunnel',
      'POST',
      withGatewayOptions(
        {
          action: 'create_tunnel',
          name: name.trim(),
          protocol,
          target: target.trim(),
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createTunnel(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      if (tokens) throw new Error(result.error || 'The tunnel was not saved.');
      return;
    }
    const next = dataOf(result.json);
    setToken(text(next.token) || null);
    setFrpc(text(next.frpcConfig));
    const created = next.tunnel && typeof next.tunnel === 'object' ? (next.tunnel as Record<string, unknown>) : {};
    if (text(created.id)) setSelectedId(text(created.id));
    setName('');
    setTarget(DEFAULT_CONNECTOR_SERVICE);
    state.setNotice('Tunnel recorded. Copy the connector command now; later reads omit the secret.');
    await state.load();
  }

  async function rotate(tokens?: GatewayTokens) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/tunnel',
      'POST',
      withGatewayOptions({ action: 'rotate_token', id: text(selected.id) }, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => rotate(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      if (tokens) throw new Error(result.error || 'The tunnel token was not rotated.');
      return;
    }
    const next = dataOf(result.json);
    setToken(text(next.token) || null);
    setFrpc(text(next.frpcConfig));
    await state.load();
  }

  async function revoke(tokens?: GatewayTokens) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/tunnel?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => revoke(next))) return;
    if (!result.ok) {
      state.setError(result.error);
      if (tokens) throw new Error(result.error || 'The tunnel was not revoked.');
      return;
    }
    setSelectedId('');
    await state.load();
  }

  return (
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Tunnels', value: tunnels.length },
        { label: 'Online', value: online },
      ]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={connected}
        provider="VaultHost connector"
        detail={text(backend.detail, 'Tunnel inventory stays available when ingress is not attached.')}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Tunnels" value={state.loading ? null : tunnels.length} />
        <HonestMeter label="Online" value={state.loading ? null : online} />
        <HonestMeter label="Ingress reachable" value={backend.reachable === true ? 'yes' : backend.configured === true ? 'no' : null} />
        <HonestMeter label="Public DNS" value={backend.relay === true ? 'Relay path' : backend.dnsPublished === true ? 'Resolves' : backend.dnsPublished === false ? 'Not published' : null} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter tunnels" />
      {gateway.modal}

      {leaf === 'overview' || leaf === 'settings' || leaf === 'install' ? (
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Tunnel', 'Status', 'Service']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [
                <button
                  key={text(row.id)}
                  type="button"
                  className="font-medium"
                  onClick={() => {
                    setSelectedId(text(row.id));
                    void loadTunnel(text(row.id));
                  }}
                >
                  {text(row.name)}
                </button>,
                text(row.statusLabel, text(row.status)),
                connectorServiceUrl(text(row.target), Number(row.localPort) || null),
              ],
            }))}
            emptyTitle="No tunnels"
            emptyHint="Create a named tunnel for the VaultHost connector."
          />
          <div className="min-w-0 space-y-2 overflow-hidden rounded border border-hairline p-3">
            {leaf !== 'install' && canCreate ? (
              <>
                <Field label="Name">
                  <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
                </Field>
                <Field label="Local URL">
                  <input className={inputClass} value={target} onChange={(event) => setTarget(event.target.value)} placeholder={DEFAULT_CONNECTOR_SERVICE} />
                </Field>
                <Field label="Protocol">
                  <select className={inputClass} value={protocol} onChange={(event) => setProtocol(event.target.value)}>
                    <option value="http">http</option>
                    <option value="https">https</option>
                    <option value="tcp">tcp</option>
                    <option value="udp">udp</option>
                  </select>
                </Field>
                <p className="text-[11px] text-text-muted-v4">Name the tunnel and local URL, then run one connector command on that machine. Default service: {DEFAULT_CONNECTOR_SERVICE}.</p>
              </>
            ) : leaf !== 'install' ? (
              <p className="text-[11px] text-text-muted-v4">This seat can view tunnels. An operator seat is required to create or change them.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {leaf !== 'install' && canCreate ? (
                <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createTunnel()}>
                  Create tunnel
                </ConsoleBtn>
              ) : null}
              {canOperate ? (
                <ConsoleBtn disabled={!selected || state.busy} onClick={() => void rotate()}>
                  Rotate token
                </ConsoleBtn>
              ) : null}
              {selected && canOperate ? (
                <ConsoleBtn variant="danger" disabled={state.busy} onClick={() => void revoke()}>
                  Revoke
                </ConsoleBtn>
              ) : null}
            </div>
            {selected && publishedUrl(selected, deskOrigin) ? (
              <p className="break-all text-xs">
                Published URL:{' '}
                <a className="underline" href={`/t/${encodeURIComponent(text(selected.name))}/`} target="_blank" rel="noreferrer">
                  {publishedUrl(selected, deskOrigin)}
                </a>
              </p>
            ) : selected ? (
              <p className="text-xs text-text-muted-v4">Open /t/{text(selected.name)}/ after the connector is Healthy.</p>
            ) : null}
            {token ? (
              <p className="break-all text-xs">Connector token (shown once): {token}</p>
            ) : null}
            {selected && token ? (
              <ConnectorSetup
                mode="tunnel"
                unit={`vh-tunnel-${text(selected.name)}`.slice(0, 60)}
                env={{ VH_TUNNEL: text(selected.id), VH_TOKEN: token }}
              />
            ) : null}
            {frpc && backend.relay !== true ? <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded border border-hairline p-2 text-xs">{frpc}</pre> : null}
            {leaf === 'install' && Array.isArray(connector.steps) ? (
              <ol className="list-decimal space-y-1 pl-5 text-sm text-text-secondary-v4 break-words">
                {connector.steps.map((step) => (
                  <li key={String(step)} className="break-words [overflow-wrap:anywhere]">{String(step)}</li>
                ))}
              </ol>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Tunnel">
            <select
              className={inputClass}
              value={selected ? text(selected.id) : ''}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {filtered.map((row) => (
                <option key={text(row.id)} value={text(row.id)}>
                  {text(row.name)} · {text(row.statusLabel, text(row.status))}
                </option>
              ))}
            </select>
          </Field>
          {!selected ? (
            <p className="text-sm text-text-muted-v4">Create a tunnel on Overview before editing hostnames, private routes, access, or logs.</p>
          ) : null}
        </div>
      )}

      {selected ? (
        <TunnelDetail
          id={text(selected.id)}
          name={text(selected.name)}
          target={text(selected.target)}
          protocol={text(selected.protocol, 'http')}
          token={token || undefined}
          onChanged={() => void state.load()}
          initialTab={tab}
          hideTabs
        />
      ) : leaf !== 'overview' && leaf !== 'settings' && leaf !== 'install' ? (
        <p className="text-sm text-text-muted-v4">
          No tunnel is selected. <Link className="underline" href="/portal/cloud/tunnels">Create a tunnel</Link> first.
        </p>
      ) : null}

      {leaf === 'connectors' && !selected && Array.isArray(connector.steps) ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-text-secondary-v4 break-words">
          {connector.steps.map((step) => (
            <li key={String(step)} className="break-words [overflow-wrap:anywhere]">{String(step)}</li>
          ))}
        </ol>
      ) : null}
    </LeafShell>
  );
}
