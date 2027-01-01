'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { TunnelDetail } from '@/components/console/TunnelDetail';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  DEFAULT_CONNECTOR_SERVICE,
  FRP_RELEASES_URL,
  connectorServiceUrl,
  sanitizeProtocol,
  sanitizeTunnelName,
  type TunnelProtocol,
} from '@/lib/tunnel/inventory';

const DESK_WORKFLOW_ID = 'tunnels';

const TUNNEL_DESK_PATH = '/portal/cloud/tunnels';
const TUNNEL_HONESTY =
  'Named tunnels check in through the VaultHost connector on this deployment. Public HTTP uses /t/<name>/, or a customer hostname after DNS points here.';

type Tunnel = {
  id: string;
  name: string;
  status: string;
  statusLabel: string;
  protocol: TunnelProtocol;
  subdomain: string;
  hostname: string;
  target: string;
  localPort: number | null;
  publicUrl: string;
  tokenPrefix: string | null;
  tokenMasked: string;
  tokenHashed: boolean;
  createdAt: string;
  connectedAt: string | null;
  canOperate?: boolean;
};

type Backend = {
  configured: boolean;
    reachable: boolean;
    dnsPublished?: boolean;
    relay?: boolean;
    title: string;
    detail: string;
  };

type Connector = {
  host: string;
  port: number;
  baseDomain: string;
  steps: string[];
};

type RevealedSecret = {
  token: string;
  frpcConfig: string;
  tunnelName: string;
};

type PendingMutation =
  | { action: 'create_tunnel'; name: string; protocol: string; target: string; intentId: string }
  | { action: 'rotate_token'; id: string; intentId: string }
  | { action: 'delete_tunnel'; id: string; intentId: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; checkout?: string };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

function statusTone(status: string) {
  if (status === 'online') return 'text-good';
  if (status === 'error') return 'text-red-300';
  return 'text-amber-300';
}

function publishedUrl(tunnel: Tunnel, backend: Backend): string {
  if (!tunnel.publicUrl) return '';
  if (backend.relay) return tunnel.publicUrl;
  if (backend.dnsPublished) return tunnel.publicUrl;
  return '';
}

export default function TunnelsManagementPage() {
  const [tunnels, setTunnels] = useState<Tunnel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backend, setBackend] = useState<Backend>({
    configured: false,
    reachable: false,
    title: 'VaultTunnel',
    detail: '',
  });
  const [connector, setConnector] = useState<Connector | null>(null);
  const [frpcConfig, setFrpcConfig] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newProtocol, setNewProtocol] = useState('http');
  const [formError, setFormError] = useState('');
  const [revealed, setRevealed] = useState<RevealedSecret | null>(null);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);
  const [canCreate, setCanCreate] = useState(true);

  const selected = tunnels.find((tunnel) => tunnel.id === selectedId) || null;

  const loadDesk = useCallback(async (keepId?: string | null, silent = false) => {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const res = await fetch('/api/cloud/tunnel');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!silent) {
          setTunnels([]);
          setSelectedId(null);
        }
        setError(apiError(json, 'Tunnels could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.tunnels) ? data.tunnels : [];
      setTunnels(list);
      setCanCreate(data.canCreate !== false);
      setBackend({
        configured: Boolean(data.backend?.configured),
        reachable: Boolean(data.backend?.reachable),
        dnsPublished: Boolean(data.backend?.dnsPublished),
        relay: Boolean(data.backend?.relay),
        title: data.backend?.title || 'VaultTunnel',
        detail: data.backend?.detail || '',
      });
      setConnector(data.connector || null);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: Tunnel) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      if (!silent) {
        setTunnels([]);
        setSelectedId(null);
      }
      setError('Tunnels could not be loaded.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/cloud/tunnel?id=${encodeURIComponent(id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Tunnel detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.tunnel) {
        setTunnels((prev) => prev.map((row) => (row.id === data.tunnel.id ? data.tunnel : row)));
      }
      setFrpcConfig(typeof data.frpcConfig === 'string' ? data.frpcConfig : '');
      if (data.backend) {
        setBackend({
          configured: Boolean(data.backend.configured),
          reachable: Boolean(data.backend.reachable),
          dnsPublished: Boolean(data.backend.dnsPublished),
          relay: Boolean(data.backend.relay),
          title: data.backend.title || 'VaultTunnel',
          detail: data.backend.detail || '',
        });
      }
      if (data.connector) setConnector(data.connector);
    } catch {
      setError('Tunnel detail could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadDesk(selectedId, true);
    }, 8000);
    const onFocus = () => { void loadDesk(selectedId, true); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadDesk, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setFrpcConfig('');
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const { live } = useDeskSync({
    path: TUNNEL_DESK_PATH,
    onRemoteChange: () => {
      void loadDesk(selectedId, true);
      if (selectedId) void loadDetail(selectedId);
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tunnels;
    return tunnels.filter((tunnel) =>
      [tunnel.name, tunnel.hostname, connectorServiceUrl(tunnel.target, tunnel.localPort), tunnel.status, tunnel.protocol].some((value) =>
        String(value).toLowerCase().includes(q),
      ),
    );
  }, [tunnels, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/tunnel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a tunnel plan before creating a tunnel.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The tunnel change was not saved.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The tunnel change was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createTunnel = async (confirmationToken?: string, intentId?: string) => {
    setFormError('');
    const name = sanitizeTunnelName(newName);
    const protocol = sanitizeProtocol(newProtocol);
    if (!name) {
      setFormError('Name must be 2–63 characters of letters, numbers, or hyphen.');
      return;
    }
    if (!protocol) {
      setFormError('Protocol must be http, https, tcp, or udp.');
      return;
    }
    const result = await mutate(
      { action: 'create_tunnel', name, protocol, target: DEFAULT_CONNECTOR_SERVICE },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'create_tunnel', name, protocol, target: DEFAULT_CONNECTOR_SERVICE, intentId: result.intentId });
      return;
    }
    if (!result) {
      setFormError('The tunnel was not created. Check the name and plan on this account.');
      return;
    }
    const data = result as { token?: string; frpcConfig?: string; tunnel?: Tunnel };
    setShowCreate(false);
    setNewName('');
    setNotice(`Tunnel ${name} saved. Copy the token now; it will not be shown in full again.`);
    if (data.token) {
      setRevealed({
        token: data.token,
        frpcConfig: data.frpcConfig || '',
        tunnelName: data.tunnel?.name || name,
      });
    }
    await loadDesk(data.tunnel?.id || selectedId);
  };

  const rotateToken = async (confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !window.confirm('Rotate this tunnel token? The previous token stops working after the connector restarts.')) {
      return;
    }
    const result = await mutate({ action: 'rotate_token', id: selected.id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'rotate_token', id: selected.id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    const data = result as { token?: string; frpcConfig?: string; tunnel?: Tunnel };
    if (data.token) {
      setRevealed({
        token: data.token,
        frpcConfig: data.frpcConfig || '',
        tunnelName: data.tunnel?.name || selected.name,
      });
    }
    setNotice('New token issued. Copy it now; it will not be shown in full again.');
    await loadDesk(selected.id);
  };

  const revokeTunnel = async (confirmationToken?: string, intentId?: string) => {
    if (!selected) return;
    if (!confirmationToken && !window.confirm(`Revoke tunnel ${selected.name}? The connector token will stop being accepted after inventory is deleted.`)) {
      return;
    }
    const result = await mutate({ action: 'delete_tunnel', id: selected.id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete_tunnel', id: selected.id, intentId: result.intentId });
      return;
    }
    if (!result) return;
    setNotice(`Revoked ${selected.name}.`);
    setSelectedId(null);
    await loadDesk(null);
  };

  const confirmPending = async (token: string) => {
    if (!pending) return;
    const intentId = pending.intentId || gatewayResult?.intentId;
    if (pending.action === 'create_tunnel') {
      setNewName(pending.name);
      setNewProtocol(pending.protocol);
      const result = await mutate(
        { action: 'create_tunnel', name: pending.name, protocol: pending.protocol, target: pending.target },
        token,
        intentId,
      );
      if (!result || (typeof result === 'object' && 'pending' in result)) return;
      const data = result as { token?: string; frpcConfig?: string; tunnel?: Tunnel };
      setShowCreate(false);
      setNewName('');
      setNotice(`Tunnel ${pending.name} saved. Copy the token now; it will not be shown in full again.`);
      if (data.token) {
        setRevealed({
          token: data.token,
          frpcConfig: data.frpcConfig || '',
          tunnelName: data.tunnel?.name || pending.name,
        });
      }
      await loadDesk(data.tunnel?.id || selectedId);
    }
    if (pending.action === 'rotate_token') await rotateToken(token, intentId);
    if (pending.action === 'delete_tunnel') await revokeTunnel(token, intentId);
    setPending(null);
    setGatewayOpen(false);
  };

  const onlineCount = tunnels.filter((tunnel) => tunnel.status === 'online').length;

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="VaultTunnel"
        description={`Create a named tunnel, run the connector on the origin machine, then open /t/<name>/ or a mapped hostname. The connector reaches localhost on that machine. ${TUNNEL_HONESTY}`}
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'VaultTunnel' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk(selectedId)} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            {canCreate ? (
              <ConsoleBtn
                variant="primary"
                onClick={() => {
                  setFormError('');
                  setShowCreate(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Create tunnel
              </ConsoleBtn>
            ) : null}
          </>
        }
      />

      <ProductConnect product="tunnels" resource={selected?.name} />

      <ProviderStatusBanner
        connected={backend.configured || backend.relay === true}
        provider="VaultHost connector"
        detail={
          backend.relay
            ? 'Named tunnels publish through the in-process relay on this deployment when the connector checks in.'
            : backend.relay
            ? 'Run the connector on the origin machine. Public HTTP is served at /t/<name>/ after that connector checks in.'
            : backend.configured
              ? backend.reachable
                ? 'FRP ingress answered the last probe. Public hostnames appear only when DNS for this deployment resolves.'
                : 'FRP ingress is configured but did not answer the last probe. Tunnels stay saved on this desk.'
              : 'The in-process relay accepts VaultHost connector check-ins on this deployment.'
        }
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <HonestMeter label="Tunnels" value={loading ? null : tunnels.length} />
        <HonestMeter label="Healthy" value={loading ? null : onlineCount} />
        <HonestMeter label="Ingress" value={backend.configured ? (backend.reachable ? 'Reachable' : 'Unreachable') : backend.relay ? 'Relay' : 'Not configured'} />
        <HonestMeter label="Public DNS" value={backend.relay ? 'Relay path' : backend.dnsPublished ? 'Resolves' : 'Not published'} />
      </div>

      <ConsoleStatStrip
        items={[
          { label: 'Tunnels', value: tunnels.length },
          { label: 'Healthy', value: onlineCount, tone: onlineCount > 0 ? 'good' : undefined },
          {
            label: backend.relay ? 'Relay' : 'Ingress',
            value: backend.configured ? (backend.reachable ? 'Reachable' : 'Unreachable') : 'Not configured',
            tone: backend.reachable ? 'good' : 'warn',
          },
          ...(backend.relay ? [] : [{ label: 'Public DNS', value: backend.dnsPublished ? 'Resolves' : 'Not published', tone: backend.dnsPublished ? ('good' as const) : ('warn' as const) }]),
          { label: 'Token storage', value: 'Hashed' },
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backend.title}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backend.detail || 'Loading tunnel backend status…'}
        </p>
        <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{TUNNEL_HONESTY}</p>
      </div>

      {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div> : null}
      {notice ? <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div> : null}

      {revealed ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 space-y-2">
          <p className="text-xs font-semibold text-amber-200">Copy this token now. It is hashed after this screen and is not shown in full again.</p>
          <code className="block text-[11px] font-mono break-all text-text-primary-v4">{revealed.token}</code>
          <div className="flex flex-wrap gap-2">
            <ConsoleBtn onClick={() => void copyText('token', revealed.token)}>
              <Copy className="h-3.5 w-3.5" /> {copied === 'token' ? 'Copied' : 'Copy token'}
            </ConsoleBtn>
            {revealed.frpcConfig && !backend.relay ? (
              <ConsoleBtn onClick={() => void copyText('revealed-config', revealed.frpcConfig)}>
                <Copy className="h-3.5 w-3.5" /> {copied === 'revealed-config' ? 'Copied' : 'Copy frpc.toml'}
              </ConsoleBtn>
            ) : null}
            <ConsoleBtn onClick={() => setRevealed(null)}>Dismiss</ConsoleBtn>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter tunnels" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading tunnels
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={tunnels.length === 0 ? 'No tunnels yet' : 'No tunnels match this filter'}
              hint="Create a named tunnel, copy the connector command, and run it beside the local service. The public URL becomes Healthy when the connector checks in."
              action={
                canCreate ? (
                  <ConsoleBtn variant="primary" onClick={() => setShowCreate(true)}>
                    Create tunnel
                  </ConsoleBtn>
                ) : undefined
              }
            />
          ) : (
            <div className="rounded-xl border border-hairline overflow-hidden">
              {filtered.map((tunnel) => (
                <button
                  key={tunnel.id}
                  type="button"
                  onClick={() => setSelectedId(tunnel.id)}
                  className={`w-full text-left px-4 py-3 border-b border-hairline last:border-b-0 ${
                    selectedId === tunnel.id ? 'bg-ink-surface-2' : 'bg-ink-surface hover:bg-ink-surface-2/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text-primary-v4">{tunnel.name}</span>
                    <span className={`text-[10px] font-mono ${statusTone(tunnel.status)}`}>{tunnel.statusLabel}</span>
                  </div>
                  <p className="text-[11px] text-text-muted-v4 mt-1 truncate">{publishedUrl(tunnel, backend) || connectorServiceUrl(tunnel.target, tunnel.localPort)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-4">
          {!selected && !loading ? (
            <ConsoleEmpty title="Select a tunnel" hint="Install the connector, wait until it is Healthy, then open the public URL or add a public hostname." />
          ) : null}

          {selected ? (
            <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary-v4">{selected.name}</h2>
                  <p className={`text-[11px] mt-1 ${statusTone(selected.status)}`}>{selected.statusLabel}</p>
                  {publishedUrl(selected, backend) ? (
                    <p className="text-[11px] font-mono text-text-secondary-v4 mt-1 break-all">{publishedUrl(selected, backend)}</p>
                  ) : (
                    <p className="text-[11px] text-text-muted-v4 mt-1">Open /t/{selected.name}/ after the connector is Healthy.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {publishedUrl(selected, backend) ? (
                    <>
                      <a href={`/t/${encodeURIComponent(selected.name)}/`} target="_blank" rel="noreferrer">
                        <ConsoleBtn>Open public URL</ConsoleBtn>
                      </a>
                      <ConsoleBtn onClick={() => void copyText('public-url', publishedUrl(selected, backend))}>
                        <Copy className="h-3.5 w-3.5" /> {copied === 'public-url' ? 'Copied' : 'Copy public URL'}
                      </ConsoleBtn>
                    </>
                  ) : null}
                  {selected.canOperate !== false ? (
                    <>
                      <ConsoleBtn onClick={() => void rotateToken()} disabled={busy}>
                        Rotate token
                      </ConsoleBtn>
                      <ConsoleBtn variant="danger" onClick={() => void revokeTunnel()} disabled={busy}>
                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                      </ConsoleBtn>
                    </>
                  ) : null}
                </div>
              </div>

              {selected.status !== 'online' ? (
                <p className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                  Run the connector on the origin machine. It reaches {connectorServiceUrl(selected.target, selected.localPort)} locally. This tunnel becomes Healthy when that connector checks in. No inbound port is required.
                </p>
              ) : null}

              <TunnelDetail
                id={selected.id}
                name={selected.name}
                target={selected.target}
                protocol={selected.protocol}
                token={revealed?.tunnelName === selected.name ? revealed.token : undefined}
                onChanged={() => void loadDetail(selected.id)}
                hideTabs
              />

              {frpcConfig && !backend.relay ? (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-semibold text-text-primary-v4">frpc.toml template</p>
                    <ConsoleBtn onClick={() => void copyText('config', revealed?.tunnelName === selected.name && revealed.frpcConfig ? revealed.frpcConfig : frpcConfig)}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'config' ? 'Copied' : 'Copy config'}
                    </ConsoleBtn>
                  </div>
                  <pre className="text-[11px] font-mono bg-ink border border-hairline rounded-xl p-3 overflow-x-auto text-text-secondary-v4">
                    {revealed?.tunnelName === selected.name && revealed.frpcConfig ? revealed.frpcConfig : frpcConfig}
                  </pre>
                </div>
              ) : null}
            </div>
          ) : null}

          {!backend.relay ? (
          <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
            <p className="text-xs font-semibold text-text-primary-v4">frpc connector</p>
            <p className="text-[11px] text-text-secondary-v4 leading-relaxed">
              Download:{' '}
              <a className="underline" href={FRP_RELEASES_URL} target="_blank" rel="noreferrer">
                {FRP_RELEASES_URL}
              </a>
              . Help: {CONTACT.email.support}.
            </p>
            <ol className="list-decimal pl-4 space-y-1 text-[11px] text-text-secondary-v4">
              {(connector?.steps || []).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {connector ? (
              <p className="text-[11px] font-mono text-text-muted-v4">
                Connector target: {connector.host}:{connector.port}
              </p>
            ) : null}
          </div>
          ) : null}
        </div>
      </div>
      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4">
            <h3 className="text-sm font-semibold text-text-primary-v4">Create tunnel</h3>
            <p className="text-[11px] text-text-secondary-v4">
              Name the tunnel, copy the token, then run the connector on the origin machine. The default local service is {DEFAULT_CONNECTOR_SERVICE}.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            {error ? (
              <p className="text-xs text-red-300">
                {error}{' '}
                <Link href="/vaulthost/pricing?category=tunnels" className="underline">
                  View plans
                </Link>
              </p>
            ) : null}
            <label className="block text-xs text-text-primary-v4">
              Name
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs"
                placeholder="office-api"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Protocol
              <select
                value={newProtocol}
                onChange={(e) => setNewProtocol(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs"
              >
                <option value="http">http</option>
                <option value="https">https</option>
                <option value="tcp">tcp</option>
                <option value="udp">udp</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setShowCreate(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" onClick={() => void createTunnel()} disabled={busy}>
                Create
              </ConsoleBtn>
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmationModal
        isOpen={gatewayOpen}
        result={gatewayResult}
        onClose={() => {
          setGatewayOpen(false);
          setPending(null);
        }}
        onConfirmTier1={confirmPending}
        onVerifyTier2={async () => undefined}
      />
    </div>
  );
}
