'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';
import { TunnelRunbook } from '@/components/console/TunnelRunbook';
import { ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskNotice, deskError, deskInput } from '@/components/console/DeskKit';
import { connectorServiceUrl, parseConnectorService } from '@/lib/tunnel/inventory';
import { ingressConfig, publicHostnameUrl, tunnelCnameTarget } from '@/lib/tunnel/ingressCopy';
import { browserTunnelUrl, tunnelOpenPath } from '@/lib/tunnel/publicOrigin';
import { CONNECTOR_LOOPBACK, formatBytes, isPublicRoute, parsePublicHostname, type TunnelRoute } from '@/lib/tunnel/routes';

function routeService(route: TunnelRoute, protocol: string): string {
  return connectorServiceUrl(`${route.host}:${route.port || 8080}`, route.port, protocol === 'https' || protocol === 'tcp' || protocol === 'udp' ? protocol : 'http');
}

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
  canOperate?: boolean;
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
  const [routeDrafts, setRouteDrafts] = useState<Record<number, string>>({});
  const [form, setForm] = useState({ description: '', target, protocol, service: connectorServiceUrl(target, null, protocol === 'https' || protocol === 'tcp' || protocol === 'udp' ? protocol : 'http') });
  const [clientKey, setClientKey] = useState('');
  const [originCheck, setOriginCheck] = useState('');
  const [deskOrigin, setDeskOrigin] = useState('');
  const routesDirty = useRef(false);
  const formDirty = useRef(false);

  const apply = useCallback((next: Detail, opts?: { forceRoutes?: boolean }) => {
    setData(next);
    if (opts?.forceRoutes || !routesDirty.current) {
      setRoutes(next.tunnel.routes);
      setRouteDrafts({});
    }
  }, []);

  const editRoutes = (next: TunnelRoute[]) => {
    routesDirty.current = true;
    setRoutes(next);
  };

  const editRouteService = (index: number, value: string, scheme: 'http' | 'tcp' | 'udp') => {
    routesDirty.current = true;
    setRouteDrafts((current) => ({ ...current, [index]: value }));
    const parsed = parseConnectorService(value);
    if (!parsed) return;
    setRoutes((current) => current.map((route, i) => (i === index ? { ...route, host: parsed.localIp, port: parsed.localPort } : route)));
  };

  const routesForSave = () => routes.map((route, index) => {
    const parsed = parseConnectorService(routeDrafts[index] || routeService(route, 'http'));
    return parsed ? { ...route, host: parsed.localIp, port: parsed.localPort } : route;
  });

  const load = useCallback(async () => {
    const res = await fetch(`/api/portal/tunnel-desk?id=${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setError(deskError(json, 'Tunnel details could not be loaded.'));
    apply(json.data);
    if (!formDirty.current) {
      const nextTarget = json.data.tunnel.target || target;
      const nextProtocol = json.data.tunnel.protocol || protocol;
      setForm({
        description: json.data.tunnel.description,
        target: nextTarget,
        protocol: nextProtocol,
        service: connectorServiceUrl(nextTarget, null, nextProtocol === 'https' || nextProtocol === 'tcp' || nextProtocol === 'udp' ? nextProtocol : 'http'),
      });
    }
  }, [id, apply, target, protocol]);

  useEffect(() => {
    setDeskOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setData(null);
    setClientKey('');
    setError('');
    setNotice('');
    routesDirty.current = false;
    formDirty.current = false;
    setForm({ description: '', target, protocol, service: connectorServiceUrl(target, null, protocol === 'https' || protocol === 'tcp' || protocol === 'udp' ? protocol : 'http') });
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
      if (action === 'routes') {
        routesDirty.current = false;
        setRouteDrafts({});
      }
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
  const canOperate = data.canOperate !== false;
  const app = data.apps.find((a) => a.id === t.accessAppId);
  const unit = `vh-tunnel-${name}`.slice(0, 60);
  const publicRoutes = routes.filter((r) => isPublicRoute(r) || r.hostname !== undefined);
  const privateRoutes = routes.filter((r) => !isPublicRoute(r) && r.hostname === undefined);
  const cnameTarget = tunnelCnameTarget();
  const shownPublicUrl = browserTunnelUrl(name, deskOrigin) || t.publicUrl || '';
  const configText = ingressConfig({ name, publicUrl: shownPublicUrl, target, protocol, routes });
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
      {!canOperate ? <DeskNotice tone="warn">This seat can view the tunnel. An operator seat is required to change it.</DeskNotice> : null}

      {tab === 'overview' ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {[
              ['Status', health],
              ['Replicas', String(t.live.replicas || replicas.length || (t.live.online ? 1 : 0))],
              ['Public URL', shownPublicUrl || '—'],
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
          {shownPublicUrl ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <a className="inline-flex" href={tunnelOpenPath(name)} target="_blank" rel="noreferrer">
                  <ConsoleBtn>Open public URL</ConsoleBtn>
                </a>
                <ConsoleBtn disabled={busy} onClick={() => {
                  setOriginCheck('Checking origin…');
                  void fetch(tunnelOpenPath(name), { cache: 'no-store' })
                    .then(async (res) => {
                      const body = await res.text();
                      setOriginCheck(res.ok ? `Origin answered ${res.status}. ${body.slice(0, 80)}` : `Public URL answered ${res.status}. ${body.replace(/<[^>]+>/g, ' ').trim().slice(0, 120)}`);
                    })
                    .catch(() => setOriginCheck('The public URL could not be reached from this browser.'));
                }}>Check origin</ConsoleBtn>
              </div>
              <DeskCode label="Public URL" value={shownPublicUrl} />
              {originCheck ? <p className="text-xs text-text-secondary-v4">{originCheck}</p> : null}
            </div>
          ) : null}
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            const next = parseConnectorService(form.service);
            if (!next) {
              setError('Enter a local service such as http://localhost:8080.');
              return;
            }
            void act('update', { description: form.description, protocol: form.protocol, target: next.target, service: form.service }, 'Tunnel settings saved.');
          }}>
            <DeskField label="Service" hint="The connector reaches this local service on the origin machine.">
              <input
                className={deskInput}
                value={form.service}
                placeholder="http://localhost:8080"
                disabled={!canOperate}
                onChange={(e) => {
                  formDirty.current = true;
                  setForm({ ...form, service: e.target.value });
                }}
              />
            </DeskField>
            <DeskField label="Protocol">
              <select className={deskInput} value={form.protocol} disabled={!canOperate} onChange={(e) => { formDirty.current = true; setForm({ ...form, protocol: e.target.value }); }}>
                {['http', 'https', 'tcp', 'udp'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </DeskField>
            <div className="sm:col-span-2">
              <DeskField label="Description">
                <input className={deskInput} value={form.description} maxLength={200} disabled={!canOperate} onChange={(e) => { formDirty.current = true; setForm({ ...form, description: e.target.value }); }} />
              </DeskField>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <ConsoleBtn type="submit" variant="primary" disabled={busy || !canOperate}>Save settings</ConsoleBtn>
              <ConsoleBtn disabled={busy || !canOperate} onClick={() => void act('pause', { paused: !t.paused }, t.paused ? 'Tunnel resumed.' : 'Tunnel paused.')}>
                {t.paused ? 'Resume tunnel' : 'Pause tunnel'}
              </ConsoleBtn>
              <ConsoleBtn disabled={busy || !canOperate || !t.live.clients} onClick={() => void act('disconnect_clients', {}, 'Clients disconnected.')}>Disconnect clients</ConsoleBtn>
              <ConsoleBtn disabled={busy} onClick={() => void load()}>Refresh</ConsoleBtn>
            </div>
          </form>
          {form.protocol === 'udp' ? <DeskNotice tone="warn">UDP stays private. Run the client connector on the machine that needs this service. The public browser URL does not carry UDP.</DeskNotice> : null}
        </div>
      ) : null}

      {tab === 'hostnames' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">
            Publish a path on this deployment URL, or map your own hostname to a local service such as http://localhost:8080. Point a CNAME for that hostname at {cnameTarget}. Traffic starts after DNS resolves here and the connector is Healthy. Unmatched paths go to the default service.
          </p>
          <div className="rounded-lg border border-hairline px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-text-primary-v4">{shownPublicUrl || 'public URL'} · catch-all /</span>
              <span className="font-mono text-text-secondary-v4">{connectorServiceUrl(target)}</span>
            </div>
            <p className="mt-1 text-text-muted-v4">CNAME target for customer hostnames: {cnameTarget}</p>
          </div>
          {publicRoutes.map((r) => {
            const i = routes.findIndex((x) => x.name === r.name);
            const liveUrl = r.hostname ? publicHostnameUrl(r.hostname, r.path || '/') : `${(shownPublicUrl || '').replace(/\/$/, '')}${r.path || '/'}`;
            return (
              <div key={r.name || i} className="space-y-2 rounded-lg border border-hairline p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.3fr_1.2fr_0.8fr_auto] items-end">
                  <DeskField label="Name"><input className={deskInput} value={r.name} disabled={!canOperate} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, name: e.target.value.toLowerCase() } : x)))} /></DeskField>
                  <DeskField label="Hostname" hint="Leave blank to use /t/<name>/"><input className={deskInput} value={r.hostname || ''} placeholder="app.example.com" disabled={!canOperate} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, hostname: e.target.value.toLowerCase() } : x)))} /></DeskField>
                  <DeskField label="Service"><input className={deskInput} value={routeDrafts[i] ?? routeService(r, 'http')} placeholder="http://localhost:8080" disabled={!canOperate} onChange={(e) => editRouteService(i, e.target.value, 'http')} /></DeskField>
                  <DeskField label="Path" hint="Optional"><input className={deskInput} value={r.path || ''} placeholder="/api" disabled={!canOperate} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)))} /></DeskField>
                  <ConsoleBtn aria-label={`Remove hostname ${r.name}`} disabled={!canOperate} onClick={() => editRoutes(routes.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></ConsoleBtn>
                </div>
                {liveUrl ? (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted-v4">
                    <span className="font-mono break-all">{liveUrl}</span>
                    {r.hostname && parsePublicHostname(r.hostname) ? (
                      <a href={liveUrl} target="_blank" rel="noreferrer"><ConsoleBtn>Open hostname</ConsoleBtn></a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn disabled={!canOperate} onClick={() => editRoutes([...routes, { name: '', host: CONNECTOR_LOOPBACK, port: 8080, hostname: '', path: '' }])}><Plus className="h-3.5 w-3.5" /> Add public hostname</ConsoleBtn>
            <ConsoleBtn disabled={!canOperate} onClick={() => editRoutes([...routes, { name: '', host: CONNECTOR_LOOPBACK, port: 8080, path: '/app' }])}><Plus className="h-3.5 w-3.5" /> Add path route</ConsoleBtn>
            <ConsoleBtn variant="primary" disabled={busy || !canOperate} onClick={() => {
              if (Object.values(routeDrafts).some((value) => value && !parseConnectorService(value))) {
                setError('Each hostname needs a local service such as http://localhost:8080.');
                return;
              }
              const next = routesForSave();
              const drafts = routes.filter((route) => route.hostname !== undefined || Boolean(route.path));
              if (drafts.some((route) => !route.name.trim())) {
                setError('Each public hostname needs a lowercase name.');
                return;
              }
              if (drafts.some((route) => route.hostname && !parsePublicHostname(route.hostname))) {
                setError('Enter a hostname such as app.example.com.');
                return;
              }
              if (drafts.some((route) => !route.path && !parsePublicHostname(route.hostname || ''))) {
                setError('Each public hostname needs a hostname, a path, or both.');
                return;
              }
              void act('routes', { routes: next }, 'Public hostnames saved.');
            }}>Save hostnames</ConsoleBtn>
          </div>
          <DeskCode label="Ingress config" value={configText} />
        </div>
      ) : null}

      {tab === 'private' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">Private routes stay off the public URL. Point each name at a local service such as {form.protocol === 'udp' ? 'udp://localhost:53' : 'tcp://localhost:22'}. A client connector elsewhere then reaches that service.</p>
          {privateRoutes.map((r) => {
            const i = routes.findIndex((x) => x.name === r.name);
            return (
              <div key={r.name || i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto] items-end">
                <DeskField label="Name"><input className={deskInput} value={r.name} disabled={!canOperate} onChange={(e) => editRoutes(routes.map((x, j) => (j === i ? { ...x, name: e.target.value.toLowerCase() } : x)))} /></DeskField>
                <DeskField label="Service"><input className={deskInput} value={routeDrafts[i] ?? routeService(r, form.protocol === 'udp' ? 'udp' : 'tcp')} placeholder={form.protocol === 'udp' ? 'udp://localhost:53' : 'tcp://localhost:22'} disabled={!canOperate} onChange={(e) => editRouteService(i, e.target.value, form.protocol === 'udp' ? 'udp' : 'tcp')} /></DeskField>
                <ConsoleBtn aria-label={`Remove route ${r.name}`} disabled={!canOperate} onClick={() => editRoutes(routes.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></ConsoleBtn>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn disabled={!canOperate} onClick={() => editRoutes([...routes, { name: '', host: CONNECTOR_LOOPBACK, port: 22 }])}><Plus className="h-3.5 w-3.5" /> Add private route</ConsoleBtn>
            {[['ssh', 22], ['postgres', 5432], ['rdp', 3389]].filter(([n]) => !routes.some((r) => r.name === n)).map(([n, p]) => (
              <ConsoleBtn key={n} disabled={!canOperate} onClick={() => editRoutes([...routes, { name: String(n), host: CONNECTOR_LOOPBACK, port: Number(p) }])}>+ {n}</ConsoleBtn>
            ))}
            <ConsoleBtn variant="primary" disabled={busy || !canOperate} onClick={() => {
              if (Object.values(routeDrafts).some((value) => value && !parseConnectorService(value))) {
                setError('Each private route needs a local service such as tcp://localhost:22.');
                return;
              }
              saveRoutes(routesForSave());
            }}>Save private routes</ConsoleBtn>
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
            <select className={deskInput} value={t.accessAppId || ''} disabled={busy || !canOperate} onChange={(e) => void act('access', { appId: e.target.value || null }, 'Access updated.')}>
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
                <ConsoleBtn variant="primary" disabled={busy || !canOperate} onClick={() => void act('client_key', {}, 'Client key issued. Copy it now.')}>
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
          publicUrl={shownPublicUrl}
          online={t.live.online}
          paused={t.paused}
          target={target}
          ingressConfig={configText}
          cnameTarget={cnameTarget}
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
