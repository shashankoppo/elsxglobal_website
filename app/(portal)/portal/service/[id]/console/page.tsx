'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Copy, ExternalLink, Eye, EyeOff, Loader2, Monitor } from 'lucide-react';
import { STATIC_IP_ABSENT, STATIC_IP_HINT } from '@/lib/console/accessFields';
import { serviceProductDesk } from '@/lib/portal/serviceProductDesk';
import { useDeskSync } from '@/hooks/use-desk-sync';

type ConsolePayload = {
  url: string | null;
  mode: 'link' | 'embed' | 'none';
  reason?: string | null;
  pending?: boolean;
  serviceName?: string;
  login?: string | null;
  password?: string | null;
  consoleLogin?: string | null;
  consolePassword?: string | null;
  sshUser?: string;
  sshPort?: number;
  staticIp?: string | null;
  osTemplate?: string | null;
  renewsAt?: string | null;
};

export default function ServiceConsolePage() {
  const params = useParams();
  const serviceId = String(params?.id || '');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ConsolePayload | null>(null);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConsolePassword, setShowConsolePassword] = useState(false);
  const [copied, setCopied] = useState('');
  const [embedFailed, setEmbedFailed] = useState(false);
  const [metrics, setMetrics] = useState<{ available?: boolean; reason?: string; cpuPercent?: number; memoryUsedMb?: number; memoryTotalMb?: number } | null>(null);
  const [metricsError, setMetricsError] = useState('');
  const [powerLive, setPowerLive] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [deskHref, setDeskHref] = useState(`/portal/service/${serviceId}`);
  const [deskLabel, setDeskLabel] = useState('service');
  const [serverConsole, setServerConsole] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useDeskSync({ path: '/portal/service', onRemoteChange: () => setReloadKey((value) => value + 1) });

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setMetricsError('');
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          window.location.href = `/portal/login?redirect=${encodeURIComponent(`/portal/service/${serviceId}/console`)}`;
          return;
        }
        const res = await fetch(`/api/portal/service-console/?serviceId=${encodeURIComponent(serviceId)}`);
        const body = await res.json().catch(() => ({}));
        if (res.status === 401) {
          window.location.href = `/portal/login?redirect=${encodeURIComponent(`/portal/service/${serviceId}/console`)}`;
          return;
        }
        if (!res.ok) throw new Error(body?.error?.message || body?.error || 'Console is not available for this service');
        if (!cancelled) setPayload(body?.data || body);
        const [metricsRes, detailRes] = await Promise.all([
          fetch(`/api/portal/metrics?serviceId=${encodeURIComponent(serviceId)}`),
          fetch(`/api/portal/services/${encodeURIComponent(serviceId)}`),
        ]);
        const metricsJson = await metricsRes.json().catch(() => ({}));
        const detailJson = await detailRes.json().catch(() => ({}));
        if (!cancelled && metricsRes.ok) {
          setMetricsError('');
          setMetrics(metricsJson.data || metricsJson);
        } else if (!cancelled) {
          setMetrics(null);
          setMetricsError(
            typeof metricsJson?.error?.message === 'string'
              ? metricsJson.error.message
              : typeof metricsJson?.error === 'string'
                ? metricsJson.error
                : 'Telemetry could not be loaded.',
          );
        }
        if (!cancelled) setPowerLive(Boolean(detailJson.data?.capabilities?.powerLive || detailJson.capabilities?.powerLive));
        const service = detailJson.data?.service || detailJson.service;
        if (!cancelled && service) {
          const desk = serviceProductDesk({
            id: serviceId,
            planId: service.planId,
            planName: service.planName,
            tier: service.tier,
          });
          setDeskHref(desk.portalHref);
          setDeskLabel(desk.label);
          setServerConsole(desk.usesServerConsole);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Console unavailable');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    if (serviceId) void run();
    return () => {
      cancelled = true;
    };
  }, [serviceId, reloadKey]);

  const runPower = async (action: 'start' | 'stop' | 'restart') => {
    setActionMessage('');
    const res = await fetch('/api/portal/server-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId, action }),
    });
    const json = await res.json().catch(() => ({}));
    setActionMessage(res.ok ? json.message || 'Power action applied.' : json.error?.message || json.error || 'Power action stayed pending.');
  };

  const copy = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-signal" />
      </div>
    );
  }

  if (!serverConsole) {
    return (
      <div className="max-w-xl mx-auto p-8 space-y-4">
        <h1 className="text-lg font-semibold">This product does not use a server console</h1>
        <p className="text-sm text-text-secondary-v4">
          {deskLabel} is operated from its product desk. SSH, power, and browser console stay on VPS and dedicated servers.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={deskHref} className="console-btn" data-variant="primary">Open {deskLabel} desk</Link>
          <Link href={`/portal/service/${serviceId}`} className="console-btn">Service record</Link>
        </div>
      </div>
    );
  }

  const deliveredLogin = payload && !payload.pending ? payload.login : null;
  const deliveredPassword = payload && !payload.pending ? payload.password : null;
  const consoleLogin = payload && !payload.pending ? payload.consoleLogin : null;
  const consolePassword = payload && !payload.pending ? payload.consolePassword : null;
  const hasConsoleAccess = Boolean(consoleLogin || consolePassword);
  const launchUrl = payload?.url || null;
  const canEmbed = Boolean(launchUrl && payload?.mode === 'embed' && !embedFailed);
  const sshCmd = payload?.staticIp
    ? `ssh ${payload.sshUser || 'root'}@${payload.staticIp}${(payload.sshPort || 22) !== 22 ? ` -p ${payload.sshPort}` : ''}`
    : '';

  return (
    <div className="flex flex-col min-h-[calc(100dvh-3rem)] lg:min-h-[calc(100dvh-2.5rem)] bg-[#070b14]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0c1220]">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`h-2.5 w-2.5 rounded-full ${launchUrl ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          <Monitor className="h-4 w-4 text-sky-300" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">Console · {payload?.serviceName || 'Server console'}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {payload?.osTemplate ? payload.osTemplate : 'Browser console'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {launchUrl ? (
            <a
              href={launchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-semibold"
            >
              Open console <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
          <Link href={`/portal/service/${serviceId}`} className="inline-flex items-center px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200">
            Manage system
          </Link>
          <Link href="/portal/console" className="inline-flex items-center px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200">
            Operations console
          </Link>
        </div>
      </div>

      <div className={`grid ${canEmbed ? 'lg:grid-cols-[300px_1fr]' : ''} flex-1 min-h-0`}>
        <aside className="border-b lg:border-b-0 lg:border-r border-white/10 p-4 space-y-3 text-xs text-slate-300">
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          {!launchUrl ? (
            <p className="text-sm text-slate-300 leading-relaxed">
              {payload?.reason || 'This server does not have a browser console session yet.'}
            </p>
          ) : (
            <p className="text-sm text-slate-300 leading-relaxed">
              {hasConsoleAccess
                ? 'Open the console in a new window. Sign in to the Guacamole gateway with the console login, then use the server login for the machine.'
                : 'Open the console in a new window. If a Guacamole gateway login appears first, use the gateway account from staff notes. The server login below is for the machine after the session starts.'}
            </p>
          )}
          {hasConsoleAccess ? (
            <>
              <Field label="Console login" value={consoleLogin || 'Not saved'} onCopy={consoleLogin ? () => copy(consoleLogin, 'console-login') : undefined} copied={copied === 'console-login'} />
              <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">Console password</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-mono text-sm text-white break-all">{consolePassword ? (showConsolePassword ? consolePassword : '••••••••') : 'Not saved'}</p>
                  {consolePassword && (
                    <span className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => setShowConsolePassword((v) => !v)} className="text-slate-400 hover:text-white" aria-label="Show console password">
                        {showConsolePassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button type="button" onClick={() => copy(consolePassword, 'console-pass')} className="text-sky-300" aria-label="Copy console password">
                        {copied === 'console-pass' ? <span className="text-[10px]">Copied</span> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : null}
          <Field label="Server login (SSH/RDP)" value={deliveredLogin || 'Not saved'} onCopy={deliveredLogin ? () => copy(deliveredLogin, 'login') : undefined} copied={copied === 'login'} />
          <div className="rounded-lg border border-white/10 bg-black/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Server password (SSH/RDP)</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="font-mono text-sm text-white break-all">{deliveredPassword ? (showPassword ? deliveredPassword : '••••••••') : 'Not saved'}</p>
              {deliveredPassword && (
                <span className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-slate-400 hover:text-white" aria-label="Show password">
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button type="button" onClick={() => copy(deliveredPassword, 'pass')} className="text-sky-300" aria-label="Copy password">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
          </div>
          <Field label="SSH user" value={`${payload?.sshUser || 'root'} · port ${payload?.sshPort || 22}`} />
          <Field
            label="Static IPv4"
            value={payload?.staticIp || STATIC_IP_ABSENT}
            hint={payload?.staticIp ? undefined : STATIC_IP_HINT}
          />
          {sshCmd ? <Field label="SSH command" value={sshCmd} onCopy={() => copy(sshCmd, 'ssh')} copied={copied === 'ssh'} /> : null}
          <div className="rounded-lg border border-white/10 bg-black/30 p-3 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Telemetry</p>
            {metricsError ? (
              <p className="text-[12px] text-rose-300">{metricsError}</p>
            ) : metrics?.available ? (
              <p className="text-sm text-white">
                CPU {typeof metrics.cpuPercent === 'number' ? `${metrics.cpuPercent.toFixed(1)}%` : 'Unavailable'}
                {metrics.memoryUsedMb != null ? ` · RAM ${Math.round(metrics.memoryUsedMb)} / ${metrics.memoryTotalMb != null ? Math.round(metrics.memoryTotalMb) : 'Unavailable'} MB` : ''}
              </p>
            ) : (
              <p className="text-[12px] text-slate-400">{metrics?.reason || 'Live telemetry is unavailable until a hypervisor reports this server.'}</p>
            )}
          </div>
          {powerLive ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void runPower('start')} className="px-2 py-1 rounded border border-white/15 text-slate-200">Start</button>
              <button type="button" onClick={() => void runPower('restart')} className="px-2 py-1 rounded border border-white/15 text-slate-200">Reboot</button>
              <button type="button" onClick={() => void runPower('stop')} className="px-2 py-1 rounded border border-white/15 text-rose-300">Stop</button>
            </div>
          ) : (
            <p className="text-[12px] text-slate-400">Power actions stay with staff while fulfillment is manual.</p>
          )}
          {actionMessage ? <p className="text-[12px] text-slate-300">{actionMessage}</p> : null}
          <div className="flex flex-col gap-1">
            <Link href={`/portal/service/${serviceId}`} className="text-sky-300 hover:underline">Host tools, DNS, and mailboxes</Link>
            <Link href="/portal/domains" className="text-sky-300 hover:underline">Domain desk</Link>
            <Link href="/portal/email" className="text-sky-300 hover:underline">Mailbox desk</Link>
            <Link href={`/portal/support?service=${encodeURIComponent(serviceId)}`} className="text-sky-300 hover:underline">
              Ask support about this console
            </Link>
          </div>
        </aside>
        {canEmbed && launchUrl ? (
          <iframe
            title="Browser console"
            src={launchUrl}
            className="w-full min-h-[70vh] lg:min-h-full bg-black border-0"
            allow="clipboard-read; clipboard-write; fullscreen"
            onError={() => setEmbedFailed(true)}
          />
        ) : launchUrl ? (
          <div className="flex flex-col items-start justify-center gap-4 p-8">
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              The console opens in its own window so the remote session can keep its login cookies. Stay on this page to copy the server login while you work.
            </p>
            <a
              href={launchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 text-white text-sm font-semibold"
            >
              Launch browser console <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <div className="p-8">
            <p className="text-sm text-slate-400 max-w-xl">
              Use SSH when a static IPv4 is saved, or wait for staff to bind a console URL to this server.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  hint,
  onCopy,
  copied,
}: {
  label: string;
  value: string;
  hint?: string;
  onCopy?: () => void;
  copied?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/30 p-3">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <div className="mt-1 flex items-start justify-between gap-2">
        <p className="font-mono text-sm text-white break-all">{value}</p>
        {onCopy && (
          <button type="button" onClick={onCopy} className="text-sky-300 shrink-0" aria-label={`Copy ${label}`}>
            {copied ? <span className="text-[10px]">Copied</span> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
      {hint && <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">{hint}</p>}
    </div>
  );
}
