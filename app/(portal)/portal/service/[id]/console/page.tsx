'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Copy, ExternalLink, Eye, EyeOff, Loader2, Monitor } from 'lucide-react';
import { STATIC_IP_ABSENT, STATIC_IP_HINT } from '@/lib/console/accessFields';

type ConsolePayload = {
  url: string | null;
  mode: 'link' | 'embed' | 'none';
  reason?: string | null;
  pending?: boolean;
  serviceName?: string;
  login?: string | null;
  password?: string | null;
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
  const [copied, setCopied] = useState('');

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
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
  }, [serviceId]);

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

  if (error || !payload?.url) {
    const deliveredLogin = payload && !payload.pending ? payload.login : null;
    const deliveredPassword = payload && !payload.pending ? payload.password : null;
    return (
      <div className="max-w-xl mx-auto px-4 py-16 space-y-4">
        <h1 className="text-2xl font-semibold">Browser console</h1>
        <p className="text-sm text-muted-foreground">
          {error || payload?.reason || 'This server does not have a browser console session yet.'}
        </p>
        {deliveredLogin || deliveredPassword ? (
          <div className="space-y-2 text-sm">
            {deliveredLogin ? <p>Console login: <span className="font-mono">{deliveredLogin}</span></p> : null}
            {deliveredPassword ? (
              <p>Console password: <span className="font-mono">{showPassword ? deliveredPassword : '••••••••'}</span>
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="ml-2 text-signal" aria-label="Show password">
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </p>
            ) : null}
          </div>
        ) : null}
        <Link href={`/portal/service/${serviceId}`} className="text-sm text-signal hover:underline">
          Back to service
        </Link>
      </div>
    );
  }

  const renews = payload.renewsAt ? new Date(payload.renewsAt) : null;
  const renewLabel = renews && !Number.isNaN(renews.getTime())
    ? renews.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Not set';

  return (
    <div className="flex flex-col min-h-[calc(100dvh-6rem)] rounded-2xl border border-hairline overflow-hidden bg-[#070b14]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0c1220]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <Monitor className="h-4 w-4 text-sky-300" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">Console · {payload.serviceName || 'Server console'}</p>
            <p className="text-[11px] text-slate-400 truncate">Browser console{payload.osTemplate ? ` · ${payload.osTemplate}` : ''}</p>
          </div>
        </div>
        <a
          href={payload.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-semibold"
        >
          Open in a new window <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] flex-1 min-h-0">
        <aside className="border-b lg:border-b-0 lg:border-r border-white/10 p-4 space-y-3 text-xs text-slate-300">
          <Field label="Console login" value={payload.login || 'Not saved'} onCopy={payload.login ? () => copy(payload.login || '', 'login') : undefined} copied={copied === 'login'} />
          <div className="rounded-lg border border-white/10 bg-black/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Console password</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="font-mono text-sm text-white break-all">{payload.password ? (showPassword ? payload.password : '••••••••') : 'Not saved'}</p>
              {payload.password && (
                <span className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-slate-400 hover:text-white" aria-label="Show password">
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button type="button" onClick={() => copy(payload.password || '', 'pass')} className="text-sky-300" aria-label="Copy password">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
          </div>
          <Field label="SSH user" value={`${payload.sshUser || 'root'} · port ${payload.sshPort || 22}`} />
          <Field
            label="Static IPv4"
            value={payload.staticIp || STATIC_IP_ABSENT}
            hint={payload.staticIp ? undefined : STATIC_IP_HINT}
          />
          <Field
            label="Next renewal"
            value={renewLabel}
            hint="A reminder goes out at 7, 3, and 1 days. The card is not charged again until the next invoice is paid."
          />
          <Link href={`/portal/service/${serviceId}`} className="inline-block text-sky-300 hover:underline">
            Back to server settings
          </Link>
        </aside>
        <iframe
          title="Browser console"
          src={payload.url}
          className="w-full min-h-[70vh] lg:min-h-full bg-black border-0"
          allow="clipboard-read; clipboard-write; fullscreen"
        />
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
