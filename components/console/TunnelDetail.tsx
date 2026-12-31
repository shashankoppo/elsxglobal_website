'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';
import { TunnelRunbook } from '@/components/console/TunnelRunbook';
import { ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskNotice, deskError, deskInput } from '@/components/console/DeskKit';
import { formatBytes, type TunnelRoute } from '@/lib/tunnel/routes';

export type TunnelReplica = {
  id: string;
  hostname: string;
  version: string;
  platform: string;
  ip: string;
  connectedAt: string;
};

export type TunnelExtra = {
  id: string;
  description: string;
  routes: TunnelRoute[];
  paused: boolean;
  accessAppId: string | null;
  clientPrefix: string | null;
  lastSeenAt: string | null;
  connector: { version?: string; hostname?: string; platform?: string; ip?: string };
  bytesIn: number;
  bytesOut: number;
  connections: number;
  live: { online: boolean; clients: number; streams: number; replicas?: number };
  publicUrl?: string;
  replicas?: TunnelReplica[];
  health?: string;
};

type Detail = {
  tunnel: TunnelExtra;
  events: Array<{ id: string; outcome: string; actor: string; ip: string; detail: string; createdAt: string | null }>;
  apps: Array<{ id: string; name: string; kind: string }>;
};

export type TunnelDetailTab = 'overview' | 'hostnames' | 'private' | 'connectors' | 'access' | 'setup' | 'activity';

export function TunnelDetail({
  id,
  name,
  target,
  protocol,
  token,
  onChanged,
  initialTab,
  hideTabs = false,
}: {
  id: string;
  name: string;
  target: string;
  protocol: string;
  token?: string;
  onChanged: () => void;
  initialTab?: TunnelDetailTab;
  hideTabs?: boolean;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [tab, setTab] = useState<TunnelDetailTab>(token ? 'setup' : initialTab || 'overview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [routes, setRoutes] = useState<TunnelRoute[]>([]);
  const [form, setForm] = useState({ description: '', target, protocol });
  const [clientKey, setClientKey] = useState('');
  const routesDirty = useRef(false);
  const formDirty = useRef(false);

  const apply = useCallback((next: Detail, opts?: { forceRoutes?: boolean }) => {
    setData(next);
    if (opts?.forceRoutes || !routesDirty.current) setRoutes(next.tunnel.routes);
  }, []);

  const editRoutes = (next: TunnelRoute[]) => {
    routesDirty.current = true;
    setRoutes(next);
  };

  const load = useCallback(async () => {
    const res = await fetch(`/api/portal/tunnel-desk?id=${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setError(deskError(json, 'Tunnel details could not be loaded.'));
    apply(json.data);
    if (!formDirty.current) {
      setForm({
        description: json.data.tunnel.description,
        target: json.data.tunnel.target || target,
        protocol: json.data.tunnel.protocol || protocol,
      });
    }
  }, [id, apply, target, protocol]);

  useEffect(() => {
    setData(null);
    setClientKey('');
    setError('');
    setNotice('');
    routesDirty.current = false;
    formDirty.current = false;
    setForm({ description: '', target, protocol });
    void load();
    const timer = window.setInterval(() => { void load(); }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (token) setTab('setup');
    else if (initialTab) setTab(initialTab);
  }, [token, initialTab]);

  const act = async (action: string, payload: Record<string, unknown>, message: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/portal/tunnel-desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, ...payload }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(deskError(json, 'The tunnel change was not saved.'));
      if (action === 'routes') routesDirty.current = false;
      if (action === 'update') formDirty.current = false;
      apply(json.data, { forceRoutes: action === 'routes' });
      if (json.data.clientKey) setClientKey(json.data.clientKey);
      setNotice(message);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The tunnel change was not saved.');
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return error ? <DeskNotice tone="error">{error}</DeskNotice> : <Loader2 className="h-4 w-4 animate-spin text-text-muted-v4" />;
  }
  const t = data.tunnel;
  const app = data.apps.find((a) => a.id === t.accessAppId);
  const unit = `vh-tunnel-${name}`.slice(0, 60);
  const publicRoutes = routes.filter((r) => r.path);
  const privateRoutes = routes.filter((r) => !r.path);
  const health = t.health || (t.paused ? 'Paused' : t.live.online ? 'Healthy' : t.lastSeenAt ? 'Down' : 'Inactive');
  const replicas = t.replicas || [];

  const saveRoutes = (next: TunnelRoute[]) => {
    editRoutes(next);
    void act('routes', { routes: next }, 'Routes saved.');
  };

  return (
    <div className="space-y-4">
      {hideTabs ? null : (
        <ConsoleTabs
          items={(
            [
              ['overview', 'Overview'],
              ['hostnames', `Public hostnames (${publicRoutes.length + 1})`],
              ['private', `Private routes (${privateRoutes.length})`],
              ['connectors', `Connectors (${replicas.length || t.live.replicas || 0})`],
              ['access', 'Access'],
              ['setup', 'Install'],
              ['activity', 'Logs'],
            ] as Array<[TunnelDetailTab, string]>
          ).map(([key, label]) => ({ label, active: tab === key, onClick: () => setTab(key) }))}
        />
      )}
      {error ? <DeskNotice tone="error">{error}</DeskNotice> : null}
      {notice ? <DeskNotice tone="ok">{notice}</DeskNotice> : null}

      {tab === 'overview' ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {[
              ['Status', health],
              ['Replicas', String(t.live.replicas || replicas.length || (t.live.online ? 1 : 0))],
              ['Public URL', t.publicUrl || '—'],
              ['Host', t.connector.hostname || '—'],
              ['Platform', t.connector.platform || '—'],
              ['Connector version', t.connector.version || '—'],
              ['Last seen', t.lastSeenAt ? new Date(t.lastSeenAt).toLocaleString() : 'Never'],
              ['Clients now', String(t.live.clients)],
              ['Open streams', String(t.live.streams)],
              ['Sent to service', formatBytes(t.bytesIn)],
              ['Received', formatBytes(t.bytesOut)],
              ['Connections', t.connections.toLocaleString()],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-hairline bg-ink-surface-2 p-3">
                <dt className="text-text-muted-v4">{k}</dt>
                <dd className="mt-1 break-all font-medium text-text-primary-v4">{v}</dd>
              </div>
            ))}
          </dl>
          {t.publicUrl ? (
            <div className="flex flex-wrap gap-2">
              <a className="inline-flex" href={t.publicUrl} target="_blank" rel="noreferrer">
                <ConsoleBtn>Open public URL</ConsoleBtn>
              </a>
              <DeskCode label="Public URL" value={t.publicUrl} />
            </div>
          ) : null}
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act('update', form, 'Tunnel settings saved.'); }}>
            <DeskField label="Local target">
              <input className={deskInput} value={form.target} onChange={(e) => { formDirty.current = true; setForm({ ...form, target: e.target.value }); }} />
            </DeskField>
            <DeskField label="Protocol">
              <select className={deskInput} value={form.protocol} onChange={(e) => { formDirty.current = true; setForm({ ...form, protocol: e.target.value }); }}>
                {['http', 'https', 'tcp', 'udp'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </DeskField>
            <div className="sm:col-span-2">
              <DeskField label="Description">
                <input className={deskInput} value={form.description} maxLength={200} onChange={(e) => { formDirty.current = true; setForm({ ...form, description: e.target.value }); }} />
              </DeskField>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <ConsoleBtn type="submit" variant="primary" disabled={busy}>Save settings</ConsoleBtn>
              <ConsoleBtn disabled={busy} onClick={() => void act('pause', { paused: !t.paused }, t.paused ? 'Tunnel resumed.' : 'Tunnel paused.')}>
                {t.paused ? 'Resume tunnel' : 'Pause tunnel'}
              </ConsoleBtn>
              <ConsoleBtn disabled={busy || !t.live.clients} onClick={() => void act('disconnect_clients', {}, 'Clients disconnected.')}>Disconnect clients</ConsoleBtn>
              <ConsoleBtn disabled={busy} onClick={() => void load()}>Refresh</ConsoleBtn>
            </div>
          </form>
          {form.protocol === 'udp' ? <DeskNotice tone="warn">The private relay carries TCP traffic. UDP routes are stored but not relayed.</DeskNotice> : null}
        </div>
      ) : null}

      {tab === 'hostnames' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">Publish a browser URL for a local HTTP service. The catch-all hostname sends unmatched paths to the default target. A path such as /api sends matching public requests to that service.</p>
          <div className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs">
            <span className="font-mono text-text-primary-v4">{t.publicUrl || 'public URL'} · catch-all /</span>
            <span className="font-mono text-text-secondary-v4">{target}</span>
          </div>
          {publicRoutes.map((r) => {
            const i = routes.findIndex((x) => x.name === r.name);
            return (
              <div key={r.name || i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.2fr_80px_1fr_auto] items-end">
                <DeskField label="Name"><input className={deskInput} value={r.name} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, name: e.target.value.toLowerCase() } : x)))} /></DeskField>
                <DeskField label="Host"><input className={deskInput} value={r.host} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, host: e.target.value } : x)))} /></DeskField>
                <DeskField label="Port"><input className={deskInput} inputMode="numeric" value={r.port || ''} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, port: Number(e.target.value.replace(/\D/g, '')) } : x)))} /></DeskField>
                <DeskField label="Path"><input className={deskInput} value={r.path || ''} placeholder="/api" onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)))} /></DeskField>
                <ConsoleBtn aria-label={`Remove hostname ${r.name}`} onClick={() => editRoutes(routes.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></ConsoleBtn>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => editRoutes([...routes, { name: '', host: '127.0.0.1', port: 0, path: '/app' }])}><Plus className="h-3.5 w-3.5" /> Add public hostname</ConsoleBtn>
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void act('routes', { routes }, 'Public hostnames saved.')}>Save hostnames</ConsoleBtn>
          </div>
        </div>
      ) : null}

      {tab === 'private' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">Private routes stay off the public URL. A client connector on another machine opens them locally, the same way a private TCP service is reached.</p>
          {privateRoutes.map((r) => {
            const i = routes.findIndex((x) => x.name === r.name);
            return (
              <div key={r.name || i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.2fr_80px_auto] items-end">
                <DeskField label="Name"><input className={deskInput} value={r.name} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, name: e.target.value.toLowerCase() } : x)))} /></DeskField>
                <DeskField label="Host"><input className={deskInput} value={r.host} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, host: e.target.value } : x)))} /></DeskField>
                <DeskField label="Port"><input className={deskInput} inputMode="numeric" value={r.port || ''} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, port: Number(e.target.value.replace(/\D/g, '')) } : x)))} /></DeskField>
                <ConsoleBtn aria-label={`Remove route ${r.name}`} onClick={() => editRoutes(routes.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></ConsoleBtn>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => editRoutes([...routes, { name: '', host: '127.0.0.1', port: 0 }])}><Plus className="h-3.5 w-3.5" /> Add private route</ConsoleBtn>
            {[['ssh', 22], ['postgres', 5432], ['rdp', 3389]].filter(([n]) => !routes.some((r) => r.name === n)).map(([n, p]) => (
              <ConsoleBtn key={n} onClick={() => editRoutes([...routes, { name: String(n), host: '127.0.0.1', port: Number(p) }])}>+ {n}</ConsoleBtn>
            ))}
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => saveRoutes(routes)}>Save private routes</ConsoleBtn>
          </div>
        </div>
      ) : null}

      {tab === 'connectors' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">Each replica is a connector process using this tunnel token. Run the install command on another origin host to add a replica. Up to 8 replicas share the same routes.</p>
          {replicas.length ? (
            <ul className="divide-y divide-hairline text-xs">
              {replicas.map((replica) => (
                <li key={replica.id} className="grid grid-cols-2 gap-2 py-2 sm:grid-cols-4">
                  <span className="font-mono text-text-primary-v4">{replica.id}</span>
                  <span>{replica.hostname || '—'}</span>
                  <span>{replica.platform || '—'}</span>
                  <span className="text-text-muted-v4">{replica.version || '—'} · {replica.connectedAt ? new Date(replica.connectedAt).toLocaleString() : '—'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ConsoleEmpty title="No connector replicas" hint="Install the connector on the origin machine. Status becomes Healthy when a replica checks in." />
          )}
          {hideTabs ? (
            <Link className="inline-flex" href="/portal/cloud/tunnels/install">
              <ConsoleBtn>Add a replica</ConsoleBtn>
            </Link>
          ) : (
            <ConsoleBtn onClick={() => setTab('setup')}>Add a replica</ConsoleBtn>
          )}
        </div>
      ) : null}

      {tab === 'access' ? (
        <div className="space-y-4">
          <DeskField label="Who can connect" hint="Leave public for the browser URL. Attach a Zero Trust application to require sign-in before the tunnel will answer.">
            <select className={deskInput} value={t.accessAppId || ''} disabled={busy} onChange={(e) => void act('access', { appId: e.target.value || null }, 'Access updated.')}>
              <option value="">Public URL, plus private client key</option>
              {data.apps.map((a) => <option key={a.id} value={a.id}>Zero Trust: {a.name}</option>)}
            </select>
          </DeskField>
          {!data.apps.length ? <Link className="text-xs text-signal underline" href="/portal/zero-trust?tab=apps">Create a Zero Trust application</Link> : null}
          {app ? (
            <div className="space-y-3">
              <p className="text-xs text-text-secondary-v4">
                People sign in at{' '}
                <a className="text-signal underline" href={`/access-login?app=${app.id}`} target="_blank" rel="noreferrer">this access link</a>{' '}
                to get a session, or services use a service token allowed by {app.name}.
              </p>
              <ConnectorSetup mode="connect" unit={`${unit}-client`} env={{ VH_TUNNEL: id, VH_SESSION: '<session from the access link>' }} />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary-v4">
                <span>Client key: <span className="font-mono">{t.clientPrefix ? `${t.clientPrefix}…` : 'not issued'}</span></span>
                <ConsoleBtn variant="primary" disabled={busy} onClick={() => void act('client_key', {}, 'Client key issued. Copy it now.')}>
                  {t.clientPrefix ? 'Rotate client key' : 'Issue client key'}
                </ConsoleBtn>
              </div>
              {clientKey ? <DeskCode label="Client key" value={clientKey} /> : null}
              <ConnectorSetup mode="connect" unit={`${unit}-client`} env={{ VH_TUNNEL: id, VH_KEY: clientKey || '<client key>' }} />
            </div>
          )}
        </div>
      ) : null}

      {tab === 'setup' ? (
        <TunnelRunbook
          tunnelId={id}
          name={name}
          token={token}
          publicUrl={t.publicUrl || ''}
          online={t.live.online}
          paused={t.paused}
          target={target}
        />
      ) : null}

      {tab === 'activity' ? (
        data.events.length ? (
          <ul className="divide-y divide-hairline text-xs">
            {data.events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
                <ConsoleChip tone={e.outcome === 'denied' ? 'bad' : e.outcome === 'allowed' ? 'good' : 'default'}>{e.outcome}</ConsoleChip>
                <span className="text-text-primary-v4">{e.detail}</span>
                <span className="text-text-muted-v4">{[e.actor, e.ip].filter(Boolean).join(' · ')}</span>
                <span className="ml-auto text-text-muted-v4">{e.createdAt ? new Date(e.createdAt).toLocaleString() : ''}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ConsoleEmpty title="No activity yet" hint="Connections and changes appear here." />
        )
      ) : null}
    </div>
  );
}
