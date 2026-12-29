'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, KeyRound, Loader2, Play, RefreshCw, RotateCw, ScrollText, Square, Trash2, Upload } from 'lucide-react';
import { ConsoleChip, ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleTabs, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { DeskCode, DeskField, DeskModal, DeskNotice, DeskPanel, deskError, deskInput } from '@/components/console/DeskKit';
import type { PublicOneClickApp } from '@/lib/deploy/one-click';
import type { AppInstall } from '@/lib/deploy/installs';

type Server = {
  id: string;
  plan_name?: string;
  status?: string;
  setup_status?: string;
  ip_address?: string | null;
  hostname?: string | null;
  os?: string | null;
  ramMb?: number | null;
  installs: AppInstall[];
  requestedApp?: string | null;
};

type Result = {
  ok?: boolean;
  installs?: AppInstall[];
  install?: AppInstall;
  output?: string;
  script?: string | null;
  message?: string;
  secrets?: Array<{ name: string; value: string }>;
};

const STATE_LABEL: Record<AppInstall['state'], { label: string; tone: 'good' | 'warn' | 'bad' | 'default' | 'signal' }> = {
  installing: { label: 'Installing', tone: 'signal' },
  installed: { label: 'Running', tone: 'good' },
  stopped: { label: 'Stopped', tone: 'warn' },
  failed: { label: 'Failed', tone: 'bad' },
  manual: { label: 'Manual install', tone: 'default' },
};

function ram(mb: number) {
  return mb >= 1024 ? `${Math.round((mb / 1024) * 10) / 10} GB` : `${mb} MB`;
}

function ready(server: Server) {
  return ['active', 'running'].includes(String(server.status || '').toLowerCase()) && server.setup_status !== 'awaiting_credentials';
}

async function send(body: Record<string, unknown>): Promise<Result> {
  const res = await fetch('/api/portal/one-click', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(deskError(json, 'The request did not finish.'));
  return json as Result;
}

export default function OneClickDeployPage() {
  const [apps, setApps] = useState<PublicOneClickApp[]>([]);
  const [servers, setServers] = useState<Server[]>([]);
  const [serverId, setServerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'catalog' | 'installed'>('catalog');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [draft, setDraft] = useState<{ app: PublicOneClickApp; port: string; expose: boolean; domain: string } | null>(null);
  const [logs, setLogs] = useState<Record<string, string>>({});
  const [viewer, setViewer] = useState<{ title: string; text: string } | null>(null);
  const [secrets, setSecrets] = useState<{ title: string; rows: Array<{ name: string; value: string }> } | null>(null);
  const polling = useRef(false);

  const server = servers.find((row) => row.id === serverId) || null;
  const installs = server?.installs || [];
  const byId = useMemo(() => new Map(apps.map((app) => [app.id, app])), [apps]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/portal/one-click');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(deskError(json, 'Could not load servers'));
      const list: Server[] = (json.services || []).map((row: Server) => ({ ...row, installs: row.installs || [] }));
      setApps(json.apps || []);
      setServers(list);
      const wanted = new URLSearchParams(window.location.search).get('service');
      setServerId((prev) => {
        if (prev && list.some((row) => row.id === prev)) return prev;
        return list.find((row) => row.id === wanted)?.id || list.find(ready)?.id || list[0]?.id || '';
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load servers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const applyInstalls = useCallback((id: string, next?: AppInstall[]) => {
    if (!next) return;
    setServers((prev) => prev.map((row) => (row.id === id ? { ...row, installs: next } : row)));
  }, []);

  const installing = installs.filter((row) => row.state === 'installing').map((row) => row.appId).join(',');
  useEffect(() => {
    if (!serverId || !installing) return;
    let cancelled = false;
    const tick = async () => {
      if (polling.current) return;
      polling.current = true;
      for (const appId of installing.split(',')) {
        try {
          const result = await send({ serviceId: serverId, appId, action: 'status' });
          if (cancelled) break;
          setLogs((prev) => ({ ...prev, [appId]: result.output || '' }));
          applyInstalls(serverId, result.installs);
          if (result.install?.state === 'installed') setNotice(`${result.install.name} is running.`);
          if (result.install?.state === 'failed') setError(`${result.install.name} failed to install. Open its log for details.`);
        } catch (e) {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Could not read install status.');
        }
      }
      polling.current = false;
    };
    void tick();
    const timer = setInterval(() => void tick(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [serverId, installing, applyInstalls]);

  const categories = useMemo(() => ['All', 'Popular', ...Array.from(new Set(apps.map((app) => app.category)))], [apps]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (category === 'Popular' && !app.popular) return false;
      if (category !== 'All' && category !== 'Popular' && app.category !== category) return false;
      return !needle || `${app.name} ${app.id} ${app.summary} ${app.category}`.toLowerCase().includes(needle);
    });
  }, [apps, query, category]);

  const openDraft = (app: PublicOneClickApp) => {
    const existing = installs.find((row) => row.appId === app.id);
    const used = new Set(installs.filter((row) => row.appId !== app.id).map((row) => row.port));
    let port = existing?.port || app.hostPort;
    while (!app.native && used.has(port)) port += 1;
    setDraft({ app, port: String(port), expose: existing ? existing.expose : !app.privateByDefault, domain: existing?.domain || '' });
  };

  const install = async () => {
    if (!draft || !server) return;
    setBusy(draft.app.id);
    setError('');
    setNotice('');
    try {
      const result = await send({
        serviceId: server.id,
        appId: draft.app.id,
        action: 'install',
        port: draft.app.native ? undefined : Number(draft.port),
        expose: draft.expose,
        domain: draft.app.native ? '' : draft.domain,
      });
      applyInstalls(server.id, result.installs);
      setLogs((prev) => ({ ...prev, [draft.app.id]: result.output || '' }));
      setDraft(null);
      setTab('installed');
      if (result.ok) setNotice(result.message || 'Install started.');
      else setError(result.message || 'Install did not start.');
      if (result.script) setViewer({ title: `${draft.app.name} install script`, text: result.script });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Install did not start.');
    } finally {
      setBusy('');
    }
  };

  const act = async (row: AppInstall, action: string) => {
    if (!server) return;
    if (action === 'remove' && !window.confirm(`Remove ${row.name}? Its containers and stored data on this server are deleted.`)) return;
    setBusy(`${row.appId}:${action}`);
    setError('');
    setNotice('');
    try {
      const result = await send({ serviceId: server.id, appId: row.appId, action });
      applyInstalls(server.id, result.installs);
      if (action === 'logs') setViewer({ title: `${row.name} logs`, text: result.output || 'No log output yet.' });
      else if (action === 'status') {
        setLogs((prev) => ({ ...prev, [row.appId]: result.output || '' }));
        setViewer({ title: `${row.name} install log`, text: result.output || 'No install log on the server.' });
      } else if (action === 'secrets') setSecrets({ title: `${row.name} credentials`, rows: result.secrets || [] });
      else if (result.ok === false) {
        setError(result.message || 'The action did not finish.');
        if (result.output) setViewer({ title: `${row.name} output`, text: result.output });
      } else setNotice(result.message || 'Done.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The action did not finish.');
    } finally {
      setBusy('');
    }
  };

  const requested = server?.requestedApp && !installs.some((row) => row.appId === server.requestedApp) ? byId.get(server.requestedApp) : undefined;
  const canInstall = Boolean(server && ready(server));

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="One-click apps"
        description="Install and manage applications on your Linux servers. Each app runs in its own containers with persistent storage."
        breadcrumbs={[{ href: '/portal', label: 'Portal' }, { label: 'One-click apps' }]}
        actions={
          <ConsoleBtn onClick={() => void load()} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </ConsoleBtn>
        }
      />

      <ConsoleStatStrip
        items={[
          { label: 'Catalog', value: apps.length },
          { label: 'Servers', value: servers.length },
          { label: 'Running here', value: installs.filter((row) => row.state === 'installed').length, tone: 'good' },
          { label: 'Installing', value: installs.filter((row) => row.state === 'installing').length },
          { label: 'Failed', value: installs.filter((row) => row.state === 'failed').length, tone: installs.some((row) => row.state === 'failed') ? 'bad' : undefined },
        ]}
      />

      {loading && !apps.length ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-text-muted-v4">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading apps
        </div>
      ) : null}

      {!loading && servers.length === 0 ? (
        <ConsoleEmpty
          title="No server on this account"
          hint="One-click apps install on a VPS, cloud, or dedicated Linux server."
          action={<Link className="console-btn" data-variant="primary" href="/vaulthost/pricing?category=vps">Browse servers</Link>}
        />
      ) : null}

      {server ? (
        <DeskPanel>
          <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] md:items-end">
            <DeskField label="Target server">
              <select className={deskInput} value={serverId} onChange={(e) => setServerId(e.target.value)}>
                {servers.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.plan_name || 'Server'} · {row.ip_address || row.hostname || 'no address'}
                  </option>
                ))}
              </select>
            </DeskField>
            <div className="text-xs"><p className="text-text-muted-v4">Status</p><p className="mt-1 text-text-primary-v4">{canInstall ? 'Ready' : 'Waiting for delivery'}</p></div>
            <div className="text-xs"><p className="text-text-muted-v4">System</p><p className="mt-1 text-text-primary-v4">{server.os || 'Linux'}</p></div>
            <div className="text-xs"><p className="text-text-muted-v4">Memory</p><p className="mt-1 text-text-primary-v4">{server.ramMb ? ram(server.ramMb) : 'See plan'}</p></div>
          </div>
          {!canInstall ? (
            <p className="mt-3 text-xs text-text-secondary-v4">
              Installs open once this server is active and its login is delivered.{' '}
              <Link className="text-signal underline" href={`/portal/service/${server.id}`}>Open server</Link>
            </p>
          ) : null}
        </DeskPanel>
      ) : null}

      {error ? <DeskNotice tone="error">{error}</DeskNotice> : null}
      {notice ? <DeskNotice tone="ok">{notice}</DeskNotice> : null}
      {requested && canInstall ? (
        <DeskNotice tone="warn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>You chose {requested.name} at checkout.</span>
            <ConsoleBtn variant="primary" onClick={() => openDraft(requested)}>Install {requested.name}</ConsoleBtn>
          </div>
        </DeskNotice>
      ) : null}

      <ConsoleTabs
        items={[
          { label: `Catalog (${apps.length})`, active: tab === 'catalog', onClick: () => setTab('catalog') },
          { label: `Installed (${installs.length})`, active: tab === 'installed', onClick: () => setTab('installed') },
        ]}
      />

      {tab === 'catalog' && apps.length ? (
        <div className="space-y-4">
          <ConsoleToolbar search={query} onSearchChange={setQuery} searchPlaceholder="Search WordPress, n8n, PostgreSQL…" />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
                className={`rounded-full border px-3 py-1 text-[11px] ${category === name ? 'border-signal text-signal' : 'border-hairline text-text-secondary-v4 hover:text-text-primary-v4'}`}
              >
                {name}
              </button>
            ))}
          </div>
          {visible.length === 0 ? <ConsoleEmpty title="No apps match" hint="Try another search or category." /> : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((app) => {
              const existing = installs.find((row) => row.appId === app.id);
              const tight = Boolean(server?.ramMb && app.minRamMb > server.ramMb);
              return (
                <article key={app.id} className="flex flex-col rounded-xl border border-hairline bg-ink-surface p-4">
                  <div className="flex items-start gap-3">
                    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-ink-surface-2 text-xs font-semibold text-signal">
                      {app.name.slice(0, 2)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-text-primary-v4">{app.name}</h3>
                      <p className="text-[11px] text-text-muted-v4">{app.category}</p>
                    </div>
                    {existing ? <ConsoleChip tone={STATE_LABEL[existing.state].tone}>{STATE_LABEL[existing.state].label}</ConsoleChip> : null}
                  </div>
                  <p className="mt-3 flex-1 text-xs leading-relaxed text-text-secondary-v4">{app.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <ConsoleChip tone={tight ? 'warn' : 'default'}>{ram(app.minRamMb)} RAM</ConsoleChip>
                    {app.hostPort ? <ConsoleChip>Port {app.hostPort}</ConsoleChip> : null}
                    {app.database ? <ConsoleChip>{app.database}</ConsoleChip> : null}
                    {app.privateByDefault ? <ConsoleChip>Private</ConsoleChip> : null}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <a href={app.docs} target="_blank" rel="noreferrer" aria-label={`${app.name} docs`} className="text-[11px] text-text-muted-v4 hover:text-signal">Docs</a>
                    {existing && existing.state !== 'failed' ? (
                      <ConsoleBtn aria-label={`Manage ${app.name}`} onClick={() => setTab('installed')}>Manage</ConsoleBtn>
                    ) : (
                      <ConsoleBtn variant="primary" aria-label={`${existing ? 'Retry' : 'Install'} ${app.name}`} disabled={!canInstall || Boolean(busy)} onClick={() => openDraft(app)}>
                        {existing ? 'Retry' : 'Install'}
                      </ConsoleBtn>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'installed' ? (
        installs.length === 0 ? (
          <ConsoleEmpty title="Nothing installed on this server" hint="Pick an app from the catalog to start." action={<ConsoleBtn variant="primary" onClick={() => setTab('catalog')}>Open catalog</ConsoleBtn>} />
        ) : (
          <div className="space-y-3">
            {installs.map((row) => {
              const app = byId.get(row.appId);
              const state = STATE_LABEL[row.state];
              const live = row.state === 'installed' || row.state === 'stopped';
              const disabled = Boolean(busy);
              return (
                <DeskPanel
                  key={row.appId}
                  title={row.name}
                  hint={`${row.domain || (row.port ? `Port ${row.port}` : 'Host install')} · ${row.domain ? 'HTTPS through the server proxy' : row.expose ? 'Public' : 'Localhost only'}`}
                  actions={<ConsoleChip tone={state.tone}>{row.state === 'installing' ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : null}{state.label}</ConsoleChip>}
                >
                  <div className="space-y-3">
                    {row.url && row.state === 'installed' ? (
                      row.expose || row.domain ? (
                        <a href={row.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-signal hover:underline">
                          {row.url} <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <p className="text-xs text-text-secondary-v4">
                          Reach it at <span className="font-mono">{row.url}</span> on the server, or publish it with{' '}
                          <Link className="text-signal underline" href="/portal/cloud/tunnels">a tunnel</Link> or{' '}
                          <Link className="text-signal underline" href="/portal/zero-trust">Zero Trust access</Link>.
                        </p>
                      )
                    ) : null}
                    {app?.login && row.state === 'installed' ? <p className="text-xs text-text-secondary-v4">{app.login}</p> : null}
                    {(row.state === 'installing' || row.state === 'failed') && logs[row.appId] ? (
                      <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-hairline bg-ink p-3 font-mono text-[11px] text-text-secondary-v4">{logs[row.appId]}</pre>
                    ) : null}
                    {row.state !== 'installing' ? (
                      <div className="flex flex-wrap gap-2">
                        {live && app && !app.native ? (
                          <>
                            {row.state === 'stopped' ? (
                              <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'start')}><Play className="h-3.5 w-3.5" /> Start</ConsoleBtn>
                            ) : (
                              <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'stop')}><Square className="h-3.5 w-3.5" /> Stop</ConsoleBtn>
                            )}
                            <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'restart')}><RotateCw className="h-3.5 w-3.5" /> Restart</ConsoleBtn>
                            <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'update')}><Upload className="h-3.5 w-3.5" /> Update</ConsoleBtn>
                            <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'logs')}><ScrollText className="h-3.5 w-3.5" /> Logs</ConsoleBtn>
                            <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'secrets')}><KeyRound className="h-3.5 w-3.5" /> Credentials</ConsoleBtn>
                            <ConsoleBtn disabled={disabled} onClick={() => openDraft(app)}>Settings</ConsoleBtn>
                          </>
                        ) : null}
                        {row.state !== 'manual' ? <ConsoleBtn disabled={disabled} onClick={() => void act(row, 'status')}>Check status</ConsoleBtn> : null}
                        {(row.state === 'failed' || row.state === 'manual') && app ? (
                          <ConsoleBtn variant="primary" disabled={disabled || !canInstall} onClick={() => openDraft(app)}>Retry</ConsoleBtn>
                        ) : null}
                        <ConsoleBtn variant="danger" disabled={disabled} onClick={() => void act(row, 'remove')}><Trash2 className="h-3.5 w-3.5" /> Remove</ConsoleBtn>
                        {busy.startsWith(`${row.appId}:`) ? <Loader2 className="h-4 w-4 animate-spin self-center text-text-muted-v4" /> : null}
                      </div>
                    ) : null}
                  </div>
                </DeskPanel>
              );
            })}
          </div>
        )
      ) : null}

      {draft ? (
        <DeskModal title={`Install ${draft.app.name}`} onClose={() => setDraft(null)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void install(); }}>
            <p className="text-xs text-text-secondary-v4">{draft.app.summary}</p>
            {server?.ramMb && draft.app.minRamMb > server.ramMb ? (
              <DeskNotice tone="warn">{draft.app.name} recommends {ram(draft.app.minRamMb)} RAM. This server has {ram(server.ramMb)}.</DeskNotice>
            ) : null}
            {draft.app.native ? (
              <p className="text-xs text-text-secondary-v4">This stack installs directly on the server operating system.</p>
            ) : (
              <>
                <DeskField label="Server port" hint="The port this app listens on.">
                  <input className={deskInput} inputMode="numeric" value={draft.port} onChange={(e) => setDraft({ ...draft, port: e.target.value.replace(/\D/g, '') })} required />
                </DeskField>
                <DeskField label="Domain (optional)" hint={`Point an A record to ${server?.ip_address || 'this server'} first. HTTPS is issued automatically.`}>
                  <input className={deskInput} value={draft.domain} placeholder="app.example.com" onChange={(e) => setDraft({ ...draft, domain: e.target.value })} />
                </DeskField>
                {!draft.domain ? (
                  <label className="flex items-start gap-2 text-xs text-text-primary-v4">
                    <input type="checkbox" className="mt-0.5" checked={draft.expose} onChange={(e) => setDraft({ ...draft, expose: e.target.checked })} />
                    <span>
                      Open this port to the internet
                      <span className="block text-[11px] text-text-muted-v4">Leave off to keep the app on localhost for SSH, a tunnel, or Zero Trust access.</span>
                    </span>
                  </label>
                ) : null}
                <p className="font-mono text-[11px] text-text-muted-v4">{draft.app.image}</p>
              </>
            )}
            {error ? <p className="text-xs text-red-300">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setDraft(null)}>Cancel</ConsoleBtn>
              <ConsoleBtn type="submit" variant="primary" disabled={Boolean(busy)}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Install
              </ConsoleBtn>
            </div>
          </form>
        </DeskModal>
      ) : null}

      {viewer ? (
        <DeskModal title={viewer.title} onClose={() => setViewer(null)} wide>
          <DeskCode value={viewer.text} />
        </DeskModal>
      ) : null}

      {secrets ? (
        <DeskModal title={secrets.title} onClose={() => setSecrets(null)} wide>
          {secrets.rows.length === 0 ? (
            <p className="text-xs text-text-secondary-v4">This app has no generated credentials.</p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-text-secondary-v4">Read from the server just now. These values are not stored in the portal.</p>
              {secrets.rows.map((row) => <DeskCode key={row.name} label={row.name} value={row.value} />)}
            </div>
          )}
        </DeskModal>
      ) : null}
    </div>
  );
}
