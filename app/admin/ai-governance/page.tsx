'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn } from '@/components/console/ConsoleKit';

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
  const modelList = models.length ? models : health?.modelsSample || [];

  return (
    <div className="space-y-4 px-4 sm:px-5 pt-4 pb-8">
      <ConsolePageHeader
        title="AI Gateway"
        description="Probe LiteLLM, sync inventory, manage providers. Empty means empty."
        breadcrumbs={[
          { href: '/admin/overview/', label: 'Admin' },
          { label: 'AI Gateway' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ConsoleChip tone={healthy ? 'good' : authBroken ? 'warn' : 'bad'}>
              {healthy ? 'Proxy OK' : authBroken ? 'Auth failed' : 'Offline'}
            </ConsoleChip>
            <ConsoleBtn disabled={busy} onClick={() => void probe()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Probe
            </ConsoleBtn>
            <ConsoleBtn
              variant="primary"
              disabled={syncBusy || !healthy}
              onClick={() => void syncModels()}
              title={healthy ? 'Upsert LiteLLM /models into inventory' : 'Authenticate first'}
            >
              {syncBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Sync models
            </ConsoleBtn>
          </div>
        }
        metrics={[
          { label: 'Configured', value: health ? String(Boolean(health.configured)) : '—' },
          { label: 'Reachable', value: health ? String(Boolean(health.reachable)) : '—' },
          { label: 'Models', value: modelList.length, tone: 'signal' },
          {
            label: 'Latency',
            value: health?.latencyMs != null ? `${health.latencyMs}ms` : '—',
            tone: healthy ? 'good' : undefined,
          },
        ]}
      />

      <div className="console-panel p-3 space-y-3">
        <div>
          <p className="text-[13px] font-medium text-text-primary-v4">LiteLLM control plane</p>
          <p className="text-[12px] text-text-muted-v4 mt-1 leading-relaxed">
            Probe runs <span className="console-mono">GET /v1/models</span>. HTTP 401 is a master-key mismatch,
            not an outage. Fix under Provisioning, then Sync.
          </p>
        </div>

        {health ? (
          <div
            className="console-probe"
            data-tone={healthy ? 'good' : authBroken ? 'warn' : 'bad'}
          >
            <p>
              configured={String(health.configured)} · reachable={String(health.reachable)} · authenticated=
              {String(health.authenticated ?? health.ok)} · ok={String(health.ok)}
              {health.statusCode != null ? ` · HTTP ${health.statusCode}` : ''}
              {health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}
            </p>
            {health.message ? (
              <p className="mt-1 whitespace-pre-wrap font-sans text-[12px] leading-relaxed opacity-90">
                {health.message}
              </p>
            ) : null}
          </div>
        ) : null}

        {authBroken ? (
          <p className="text-[12px] text-warn">
            Next:{' '}
            <Link href="/admin/settings-provisioning/" className="underline text-signal">
              Settings → Provisioning
            </Link>
            {' '}→ paste the resolved LiteLLM master key → Save → Probe again.
          </p>
        ) : null}

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted-v4 mb-1.5">
            Models from proxy
          </p>
          {modelList.length === 0 ? (
            <p className="text-[12px] text-text-muted-v4">
              None listed — authenticate, then Sync to fill inventory below.
            </p>
          ) : (
            <ul className="console-mono max-h-36 overflow-auto space-y-0.5 text-text-secondary-v4">
              {modelList.slice(0, 40).map((m) => (
                <li key={m}>{m}</li>
              ))}
              {modelList.length > 40 ? <li>…+{modelList.length - 40} more</li> : null}
            </ul>
          )}
          {syncNote ? <p className="text-[11px] text-text-muted-v4 mt-2">{syncNote}</p> : null}
        </div>
      </div>

      <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />
    </div>
  );
}
