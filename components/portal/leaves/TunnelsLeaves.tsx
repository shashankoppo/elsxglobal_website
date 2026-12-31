'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Named tunnels check in through the VaultHost FRP connector (vh-connect) on this deployment.';

function publishedUrl(row: Record<string, unknown>, backend: Record<string, unknown>): string {
  const url = text(row.publicUrl);
  if (!url) return '';
  if (backend.relay === true) return url;
  if (backend.dnsPublished === true) return url;
  return '';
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
  const [target, setTarget] = useState('http://127.0.0.1:8080');
  const [token, setToken] = useState<string | null>(null);
  const [frpc, setFrpc] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const filtered = useMemo(
    () => tunnels.filter((row) => matchesQuery(`${text(row.name)} ${text(row.hostname)} ${text(row.target)} ${text(row.status)}`, search)),
    [tunnels, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;
  const online = tunnels.filter((row) => text(row.status) === 'online').length;
  const connected = Boolean(backend.configured) || backend.relay === true;

  async function loadTunnel(id: string) {
    const result = await getJson(`/api/cloud/tunnel?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setFrpc(text(next.frpcConfig));
  }

  async function createTunnel() {
    state.setBusy(true);
    const result = await sendJson('/api/cloud/tunnel', 'POST', {
      action: 'create_tunnel',
      name: name.trim(),
      protocol,
      target: target.trim(),
    });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setToken(text(next.token) || null);
    setFrpc(text(next.frpcConfig));
    state.setNotice('Tunnel recorded. Copy the connector token now; later reads omit the secret.');
    await state.load();
  }

  async function rotate() {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson('/api/cloud/tunnel', 'POST', { action: 'rotate_token', id: text(selected.id) });
    state.setBusy(false);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    setToken(text(next.token) || null);
    setFrpc(text(next.frpcConfig));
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
        provider="VaultHost FRP connector"
        detail={text(backend.detail, 'Tunnel inventory stays available when ingress is not attached.')}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Tunnels" value={state.loading ? null : tunnels.length} />
        <HonestMeter label="Online" value={state.loading ? null : online} />
        <HonestMeter label="Ingress reachable" value={backend.reachable === true ? 'yes' : backend.configured === true ? 'no' : null} />
        <HonestMeter label="Public DNS" value={backend.relay === true ? 'Relay path' : backend.dnsPublished === true ? 'Resolves' : backend.dnsPublished === false ? 'Not published' : null} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter tunnels" />

      {leaf === 'connectors' || leaf === 'overview' ? (
        <div className="space-y-3">
          <p className="text-sm text-text-secondary-v4">
            Connector check-in uses the VaultHost FRP connector. Port {text(connector.port, '—')} · base {text(connector.baseDomain, 'this deployment')}.
          </p>
          <LeafTable
            columns={['Tunnel', 'Status', 'Last token prefix', 'Connected']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.statusLabel, text(row.status)), text(row.tokenMasked, text(row.tokenPrefix, '—')), text(row.connectedAt, '—')],
            }))}
            emptyTitle="No connectors"
            emptyHint="Create a tunnel, then run the VaultHost connector with the issued token."
          />
          {Array.isArray(connector.steps) ? (
            <ol className="list-decimal space-y-1 pl-5 text-sm text-text-secondary-v4">
              {connector.steps.map((step) => (
                <li key={String(step)}>{String(step)}</li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}

      {leaf === 'routes' ? (
        <LeafTable
          columns={['Tunnel', 'Protocol', 'Public URL', 'Origin target']}
          rows={filtered.map((row) => ({
            id: text(row.id),
            cells: [text(row.name), text(row.protocol), publishedUrl(row, backend) || 'Unpublished', text(row.target)],
          }))}
          emptyTitle="No tunnel routes"
          emptyHint="Create a tunnel. A public URL appears only when the tunnel runtime publishes it."
        />
      ) : null}

      {leaf === 'settings' || leaf === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Tunnel', 'Status', 'Target']}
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
                text(row.target),
              ],
            }))}
            emptyTitle="No tunnels"
            emptyHint="Create a named tunnel for the VaultHost connector."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Protocol">
              <select className={inputClass} value={protocol} onChange={(event) => setProtocol(event.target.value)}>
                <option value="http">http</option>
                <option value="https">https</option>
                <option value="tcp">tcp</option>
                <option value="udp">udp</option>
              </select>
            </Field>
            <Field label="Local target">
              <input className={inputClass} value={target} onChange={(event) => setTarget(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn variant="primary" disabled={state.busy || !name.trim()} onClick={() => void createTunnel()}>
                Create tunnel
              </ConsoleBtn>
              <ConsoleBtn disabled={!selected || state.busy} onClick={() => void rotate()}>
                Rotate token
              </ConsoleBtn>
              {selected ? (
                <ConsoleBtn
                  variant="danger"
                  disabled={state.busy}
                  onClick={() =>
                    void sendJson(`/api/cloud/tunnel?id=${encodeURIComponent(text(selected.id))}`, 'DELETE').then(() => state.load())
                  }
                >
                  Revoke
                </ConsoleBtn>
              ) : null}
            </div>
            {selected && publishedUrl(selected, backend) ? (
              <p className="break-all text-xs">Published URL: {publishedUrl(selected, backend)}</p>
            ) : selected ? (
              <p className="text-xs text-text-muted-v4">Public URL is unpublished until the tunnel runtime publishes it.</p>
            ) : null}
            {token ? <p className="break-all text-xs">Connector token (shown once): {token}</p> : null}
            {frpc ? <pre className="overflow-x-auto rounded border border-hairline p-2 text-xs">{frpc}</pre> : null}
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
