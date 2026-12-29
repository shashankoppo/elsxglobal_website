'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { ConnectorSetup } from '@/components/console/ConnectorSetup';
import { ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskNotice, deskError, deskInput } from '@/components/console/DeskKit';
import { formatBytes, type TunnelRoute } from '@/lib/tunnel/routes';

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
  live: { online: boolean; clients: number; streams: number };
};

type Detail = {
  tunnel: TunnelExtra;
  events: Array<{ id: string; outcome: string; actor: string; ip: string; detail: string; createdAt: string | null }>;
  apps: Array<{ id: string; name: string; kind: string }>;
};

type Tab = 'overview' | 'routes' | 'access' | 'setup' | 'activity';

export function TunnelDetail({
  id,
  name,
  target,
  protocol,
  token,
  onChanged,
}: {
  id: string;
  name: string;
  target: string;
  protocol: string;
  token?: string;
  onChanged: () => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [tab, setTab] = useState<Tab>(token ? 'setup' : 'overview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [routes, setRoutes] = useState<TunnelRoute[]>([]);
  const [form, setForm] = useState({ description: '', target, protocol });
  const [clientKey, setClientKey] = useState('');

  const apply = useCallback((next: Detail) => {
    setData(next);
    setRoutes(next.tunnel.routes);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch(`/api/portal/tunnel-desk?id=${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setError(deskError(json, 'Tunnel details could not be loaded.'));
    apply(json.data);
    setForm((f) => ({ ...f, description: json.data.tunnel.description }));
  }, [id, apply]);

  useEffect(() => {
    setData(null);
    setClientKey('');
    setError('');
    setNotice('');
    setForm({ description: '', target, protocol });
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (token) setTab('setup');
  }, [token]);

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
      apply(json.data);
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

  return (
    <div className="space-y-4">
      <ConsoleTabs
        items={(
          [
            ['overview', 'Overview'],
            ['routes', `Routes (${t.routes.length + 1})`],
            ['access', 'Access'],
            ['setup', 'Connector'],
            ['activity', 'Activity'],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => ({ label, active: tab === key, onClick: () => setTab(key) }))}
      />
      {error ? <DeskNotice tone="error">{error}</DeskNotice> : null}
      {notice ? <DeskNotice tone="ok">{notice}</DeskNotice> : null}

      {tab === 'overview' ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {[
              ['Connector', t.paused ? 'Paused' : t.live.online ? 'Online' : 'Offline'],
              ['Host', t.connector.hostname || '—'],
              ['Platform', t.connector.platform || '—'],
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
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void act('update', form, 'Tunnel settings saved.'); }}>
            <DeskField label="Local target">
              <input className={deskInput} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
            </DeskField>
            <DeskField label="Protocol">
              <select className={deskInput} value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })}>
                {['http', 'https', 'tcp', 'udp'].map((p) => <option key={p}>{p}</option>)}
              </select>
            </DeskField>
            <div className="sm:col-span-2">
              <DeskField label="Description">
                <input className={deskInput} value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} />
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

      {tab === 'routes' ? (
        <div className="space-y-3">
          <p className="text-xs text-text-secondary-v4">One connector can publish several services on its network.</p>
          <div className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs">
            <span className="font-mono text-text-primary-v4">default</span>
            <span className="font-mono text-text-secondary-v4">{target}</span>
          </div>
          {routes.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.4fr_90px_auto] items-end gap-2">
              <DeskField label="Name"><input className={deskInput} value={r.name} onChange={(e) => setRoutes(routes.map((x, j) => (j === i ? { ...x, name: e.target.value.toLowerCase() } : x)))} /></DeskField>
              <DeskField label="Host"><input className={deskInput} value={r.host} onChange={(e) => setRoutes(routes.map((x, j) => (j === i ? { ...x, host: e.target.value } : x)))} /></DeskField>
              <DeskField label="Port"><input className={deskInput} inputMode="numeric" value={r.port || ''} onChange={(e) => setRoutes(routes.map((x, j) => (j === i ? { ...x, port: Number(e.target.value.replace(/\D/g, '')) } : x)))} /></DeskField>
              <ConsoleBtn aria-label={`Remove route ${r.name}`} onClick={() => setRoutes(routes.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></ConsoleBtn>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => setRoutes([...routes, { name: '', host: '127.0.0.1', port: 0 }])}><Plus className="h-3.5 w-3.5" /> Add route</ConsoleBtn>
            {[['ssh', 22], ['postgres', 5432], ['rdp', 3389]].filter(([n]) => !routes.some((r) => r.name === n)).map(([n, p]) => (
              <ConsoleBtn key={n} onClick={() => setRoutes([...routes, { name: String(n), host: '127.0.0.1', port: Number(p) }])}>+ {n}</ConsoleBtn>
            ))}
            <ConsoleBtn variant="primary" disabled={busy} onClick={() => void act('routes', { routes }, 'Routes saved.')}>Save routes</ConsoleBtn>
          </div>
        </div>
      ) : null}

      {tab === 'access' ? (
        <div className="space-y-4">
          <DeskField label="Who can connect" hint="Attach a Zero Trust application to require its policies for every connection.">
            <select className={deskInput} value={t.accessAppId || ''} disabled={busy} onChange={(e) => void act('access', { appId: e.target.value || null }, 'Access updated.')}>
              <option value="">Anyone with the client key</option>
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
        <div className="space-y-3">
          {!token ? <DeskNotice tone="warn">The connector token is shown only once. Rotate the token if you no longer have it.</DeskNotice> : null}
          <ConnectorSetup mode="tunnel" unit={unit} env={{ VH_TUNNEL: id, VH_TOKEN: token || '<connector token>' }} />
        </div>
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
