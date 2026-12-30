'use client';

import { useMemo, useState } from 'react';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';

const HONESTY = 'Named tunnels check in through the VaultHost connector on this deployment.';

export function TunnelsLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/tunnels', '/api/cloud/tunnel');
  const payload = dataOf(state.payload);
  const tunnels = asList(payload.tunnels);
  const connector = payload.connector && typeof payload.connector === 'object' ? (payload.connector as Record<string, unknown>) : {};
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
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[
        { label: 'Tunnels', value: tunnels.length },
        { label: 'Online', value: tunnels.filter((row) => text(row.status) === 'online').length },
      ]}
      onRefresh={() => void state.load()}
    >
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
          columns={['Tunnel', 'Protocol', 'Public host', 'Origin target']}
          rows={filtered.map((row) => ({
            id: text(row.id),
            cells: [text(row.name), text(row.protocol), text(row.hostname, text(row.publicUrl)), text(row.target)],
          }))}
          emptyTitle="No tunnel routes"
          emptyHint="Create a tunnel to publish a hostname on this deployment."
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
            {token ? <p className="break-all text-xs">Connector token (shown once): {token}</p> : null}
            {frpc ? <pre className="overflow-x-auto rounded border border-hairline p-2 text-xs">{frpc}</pre> : null}
          </div>
        </div>
      ) : null}
    </LeafShell>
  );
}
