'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';

type ProbeHealth = {
  ok?: boolean;
  configured?: boolean;
  reachable?: boolean;
  authenticated?: boolean;
  statusCode?: number;
  latencyMs?: number;
  message?: string;
  modelsSample?: string[];
};

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  const [health, setHealth] = useState<ProbeHealth | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNote, setSyncNote] = useState('');

  const probe = useCallback(async () => {
    setBusy(true);
    setSyncNote('');
    const [healthRes, gwRes] = await Promise.all([
      adminFetch('test-backend-service', { backend: 'litellm' }),
      fetch('/api/cloud/ai-gateway', { credentials: 'include' }),
    ]);
    if (healthRes.ok) {
      setHealth(await healthRes.json().catch(() => null));
    } else {
      setHealth({ ok: false, message: 'Probe failed' });
    }
    if (gwRes.ok) {
      const json = await gwRes.json().catch(() => ({}));
      const list = json?.data?.models || json?.models || [];
      setModels(
        Array.isArray(list)
          ? list.map((m: unknown) =>
              typeof m === 'string' ? m : String((m as { id?: string }).id || m)
            )
          : []
      );
    } else {
      setModels([]);
    }
    setBusy(false);
  }, []);

  const syncModels = useCallback(async () => {
    setSyncBusy(true);
    setSyncNote('');
    try {
      const res = await adminFetch('sync-litellm-models', {});
      const json = await res.json().catch(() => ({}));
      setSyncNote(String(json.message || (json.ok ? 'Synced' : 'Sync failed')));
      if (json.probe) setHealth(json.probe);
      if (json.ok) {
        context?.showToast?.('success', json.message || `Synced ${json.synced || 0} models`);
        await probe();
      } else {
        context?.showToast?.('error', json.message || 'Sync failed');
      }
    } catch {
      setSyncNote('Sync request failed');
      context?.showToast?.('error', 'Sync request failed');
    }
    setSyncBusy(false);
  }, [context, probe]);

  useEffect(() => {
    void probe();
  }, [probe]);

  if (!context) return null;

  const authBroken = Boolean(health?.reachable && health?.ok === false);
  const healthy = Boolean(health?.ok);

  return (
    <div className="space-y-4 px-4 sm:px-6 pt-4">
      <ConsolePageHeader
        title="AI Gateway"
        description="Probe LiteLLM, sync model inventory, and manage platform providers. Empty inventory is honest — nothing is simulated."
        breadcrumbs={[
          { href: '/admin/overview/', label: 'Admin' },
          { label: 'AI Gateway' },
        ]}
        actions={
          <ConsoleChip tone={healthy ? 'good' : authBroken ? 'warn' : 'bad'}>
            {healthy ? 'Proxy OK' : authBroken ? 'Auth failed' : 'Offline'}
          </ConsoleChip>
        }
      />
      <div className="console-panel p-4 text-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium text-text-primary-v4">LiteLLM control plane</p>
            <p className="text-text-muted-v4 mt-1 text-[13px]">
              Probe checks reachability and authenticates with{' '}
              <code className="text-xs">GET /v1/models</code>. HTTP 401 means the master key is wrong —
              not a network outage. Fix under Provisioning, then Sync inventory.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void probe()}
              className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Probe
            </button>
            <button
              type="button"
              disabled={syncBusy || !healthy}
              onClick={() => void syncModels()}
              className="inline-flex items-center gap-1.5 rounded border border-signal/40 bg-signal/10 px-2.5 py-1 text-xs text-signal disabled:opacity-50"
              title={healthy ? 'Upsert LiteLLM /models into cloud_ai_providers' : 'Authenticate first (Probe must be ok)'}
            >
              {syncBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Sync models → inventory
            </button>
          </div>
        </div>

        {health && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs font-mono space-y-1 ${
              healthy
                ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                : authBroken
                  ? 'border-amber-500/30 bg-amber-500/5 text-amber-800 dark:text-amber-300'
                  : 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-400'
            }`}
          >
            <p>
              configured={String(health.configured)} · reachable={String(health.reachable)} · authenticated=
              {String(health.authenticated ?? health.ok)} · ok={String(health.ok)}
              {health.statusCode != null ? ` · HTTP ${health.statusCode}` : ''}
              {health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}
            </p>
            {health.message ? <p className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed">{health.message}</p> : null}
          </div>
        )}

        {authBroken ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Next step:{' '}
            <Link href="/admin/settings-provisioning/" className="underline text-signal">
              Settings → Provisioning
            </Link>
            {' '}→ paste the <strong>resolved</strong> LiteLLM master key (from Coolify LiteLLM env — the real{' '}
            <code className="text-[11px]">sk-…</code> value, never an unsubstituted template) → Save → Probe
            here again.
          </p>
        ) : null}

        <div>
          <p className="text-xs font-medium mb-1">Models from proxy</p>
          {models.length === 0 && !(health?.modelsSample?.length) ? (
            <p className="text-xs text-muted-foreground">
              None listed — authenticate the proxy first, then Sync to fill the inventory table below.
            </p>
          ) : (
            <ul className="text-[11px] font-mono max-h-32 overflow-auto space-y-0.5">
              {(models.length ? models : health?.modelsSample || []).slice(0, 40).map((m) => (
                <li key={m}>{m}</li>
              ))}
              {(models.length || health?.modelsSample?.length || 0) > 40 && (
                <li>…+{(models.length || health?.modelsSample?.length || 0) - 40} more</li>
              )}
            </ul>
          )}
          {syncNote ? <p className="text-[11px] text-muted-foreground mt-2">{syncNote}</p> : null}
        </div>
      </div>
      <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />
    </div>
  );
}
