'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, RefreshCw } from 'lucide-react';

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  const [health, setHealth] = useState<{
    ok?: boolean;
    configured?: boolean;
    reachable?: boolean;
    statusCode?: number;
    latencyMs?: number;
    message?: string;
  } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const probe = useCallback(async () => {
    setBusy(true);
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
      setModels(Array.isArray(list) ? list.map((m: unknown) => (typeof m === 'string' ? m : String((m as { id?: string }).id || m))) : []);
    } else {
      setModels([]);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    void probe();
  }, [probe]);

  if (!context) return null;

  return (
    <div className="space-y-4">
      <div className="mx-6 mt-6 rounded-xl border border-border p-4 text-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium">LiteLLM control plane</p>
            <p className="text-muted-foreground mt-1">
              Health uses the same <code className="text-xs">test-backend-service</code> probe as Provisioning.
              Models come from the entitled gateway GET when the sidecar is up — no fabricated spend or cache %.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void probe()}
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Probe
          </button>
        </div>
        {health && (
          <p className="text-xs font-mono">
            configured={String(health.configured)} · reachable={String(health.reachable)} · ok=
            {String(health.ok)}
            {health.statusCode != null ? ` · HTTP ${health.statusCode}` : ''}
            {health.latencyMs != null ? ` · ${health.latencyMs}ms` : ''}
            {health.message ? ` · ${health.message}` : ''}
          </p>
        )}
        <div>
          <p className="text-xs font-medium mb-1">Models from proxy</p>
          {models.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              None listed — set LiteLLM URL/key under{' '}
              <Link href="/admin/settings-provisioning/" className="text-signal underline">
                Settings → Provisioning
              </Link>
              , start the sidecar, then Probe.
            </p>
          ) : (
            <ul className="text-[11px] font-mono max-h-32 overflow-auto space-y-0.5">
              {models.slice(0, 40).map((m) => (
                <li key={m}>{m}</li>
              ))}
              {models.length > 40 && <li>…+{models.length - 40} more</li>}
            </ul>
          )}
        </div>
      </div>
      <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />
    </div>
  );
}
