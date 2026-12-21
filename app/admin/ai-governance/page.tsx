'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, RefreshCw } from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleTabs } from '@/components/console/ConsoleKit';
import { KB_ARTICLES } from '@/app/(vaulthost)/vaulthost/kb/kb-data';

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

type SopRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary?: string;
  kb_slug?: string | null;
  status?: string;
};

type TabId = 'autonomy' | 'control' | 'inventory' | 'related';

type AutonomyPolicy = {
  mode: string;
  label: string;
  summary: string;
  allowsReadTools: boolean;
  allowsWriteTools: boolean;
  allowsMcp: boolean;
  mutationsRequireApproval: boolean;
  maxToolRoundsHint: number;
};

type ControlPlane = {
  generatedAt?: string;
  autonomy?: AutonomyPolicy;
  modes?: AutonomyPolicy[];
  capacity?: {
    maxConcurrent?: number;
    inFlight?: number;
    queued?: number;
    circuits?: Record<string, { state: string; failures: number }>;
    note?: string;
  };
  specialists?: Array<{ id: string; label: string; preferredTools: string[] }>;
  modelAttempts?: string[];
  inventory?: { providers: number; operational: number; table: string };
  honesty?: string[];
  surfaces?: Record<string, string>;
};

const AI_SCHEMA = [
  { column: 'id', type: 'uuid', note: 'Primary key' },
  { column: 'tenant_id', type: 'text', note: 'platform for synced LiteLLM models' },
  { column: 'provider_id', type: 'text', note: 'Unique with tenant — litellm:{model}' },
  { column: 'provider_name', type: 'text', note: 'Display / model id' },
  { column: 'default_model', type: 'text', note: 'Routed model id' },
  { column: 'status', type: 'text', note: 'operational · maintenance · degraded · active · suspended' },
  { column: 'api_key_masked', type: 'text', note: 'Never stores raw secrets' },
  { column: 'spend_limit_usd / spend_current_usd', type: 'numeric', note: 'Budget counters' },
];

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  const [tab, setTab] = useState<TabId>('autonomy');
  const [health, setHealth] = useState<ProbeHealth | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNote, setSyncNote] = useState('');
  const [sops, setSops] = useState<SopRow[]>([]);
  const [sopsLoading, setSopsLoading] = useState(false);
  const [plane, setPlane] = useState<ControlPlane | null>(null);
  const [planeBusy, setPlaneBusy] = useState(false);
  const [modeBusy, setModeBusy] = useState(false);

  const kbHits = useMemo(
    () =>
      KB_ARTICLES.filter(
        (a) =>
          a.category === 'ai-gateway' ||
          /ai|llm|gateway|sop|knowledge/i.test(`${a.title} ${a.tags.join(' ')} ${a.slug}`)
      ).slice(0, 12),
    []
  );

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
        setTab('inventory');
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

  const loadSops = useCallback(async () => {
    setSopsLoading(true);
    try {
      const res = await fetch('/api/platform/sops?status=all&audience=all&steps=0');
      const json = await res.json().catch(() => ({}));
      const rows: SopRow[] = json.data?.sops || json.sops || [];
      setSops(
        rows.filter(
          (s) =>
            s.category === 'ai' ||
            /ai|llm|gateway|litellm|agent/i.test(`${s.title} ${s.slug} ${s.summary || ''}`)
        )
      );
    } catch {
      setSops([]);
    }
    setSopsLoading(false);
  }, []);

  const loadPlane = useCallback(async () => {
    setPlaneBusy(true);
    const res = await adminFetch('get-agent-control-plane', {});
    if (res.ok) {
      setPlane(await res.json().catch(() => null));
    } else {
      setPlane(null);
    }
    setPlaneBusy(false);
  }, []);

  const setMode = useCallback(
    async (mode: string) => {
      setModeBusy(true);
      const res = await adminFetch('set-agent-autonomy', { mode });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        context?.showToast?.('success', `Autonomy → ${json.autonomy?.label || mode}`);
        await loadPlane();
      } else {
        context?.showToast?.('error', json.error || 'Could not set autonomy mode');
      }
      setModeBusy(false);
    },
    [context, loadPlane]
  );

  useEffect(() => {
    void probe();
    void loadPlane();
  }, [probe, loadPlane]);

  useEffect(() => {
    if (tab === 'related') void loadSops();
    if (tab === 'autonomy') void loadPlane();
  }, [tab, loadSops, loadPlane]);

  if (!context) return null;

  const authBroken = Boolean(health?.reachable && health?.ok === false);
  const healthy = Boolean(health?.ok);
  const modelList = models.length ? models : health?.modelsSample || [];

  return (
    <div className="space-y-4 px-4 sm:px-5 pt-4 pb-8">
      <ConsolePageHeader
        title="AI Gateway"
        description="Autonomy modes, LiteLLM plane, inventory, SOPs/KB — dual-control gated, not unsupervised AGI."
        breadcrumbs={[
          { href: '/admin/overview/', label: 'Admin' },
          { label: 'AI Gateway' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ConsoleChip tone="signal">{plane?.autonomy?.label || 'Assist'}</ConsoleChip>
            <ConsoleChip tone={healthy ? 'good' : authBroken ? 'warn' : 'bad'}>
              {healthy ? 'Proxy OK' : authBroken ? 'Auth failed' : 'Offline'}
            </ConsoleChip>
            <ConsoleBtn disabled={busy || planeBusy} onClick={() => { void probe(); void loadPlane(); }}>
              {busy || planeBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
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
          { label: 'Autonomy', value: plane?.autonomy?.mode || '—', tone: 'signal' },
          { label: 'In flight', value: plane?.capacity?.inFlight ?? '—' },
          { label: 'Inventory', value: plane?.inventory?.operational ?? '—' },
          {
            label: 'Latency',
            value: health?.latencyMs != null ? `${health.latencyMs}ms` : '—',
            tone: healthy ? 'good' : undefined,
          },
        ]}
      />

      <ConsoleTabs
        items={[
          { label: 'Autonomy', active: tab === 'autonomy', onClick: () => setTab('autonomy') },
          { label: 'Inventory', active: tab === 'inventory', onClick: () => setTab('inventory') },
          { label: 'Control plane', active: tab === 'control', onClick: () => setTab('control') },
          { label: 'SOPs · KB · Schema', active: tab === 'related', onClick: () => setTab('related') },
        ]}
      />

      {tab === 'autonomy' ? (
        <div className="space-y-4">
          <div className="console-panel p-3 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-text-primary-v4">Agent autonomy</p>
                <p className="text-[12px] text-text-muted-v4 mt-1 max-w-2xl leading-relaxed">
                  Four honest modes. Mutations never skip Action Gateway dual-control — unlike marketing
                  &quot;fully autonomous&quot; claims from hyperscalers&apos; blog posts.
                </p>
              </div>
              <Link href="/admin/approval-queue/" className="text-[11px] text-signal hover:underline">
                Approval queue →
              </Link>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {(plane?.modes || []).map((m) => {
                const active = plane?.autonomy?.mode === m.mode;
                return (
                  <button
                    key={m.mode}
                    type="button"
                    disabled={modeBusy}
                    onClick={() => void setMode(m.mode)}
                    className={`text-left rounded border p-3 transition-colors ${
                      active
                        ? 'border-signal/50 bg-signal/10'
                        : 'border-hairline hover:border-hairline-2 bg-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-text-primary-v4">{m.label}</span>
                      {active ? <ConsoleChip tone="signal">Active</ConsoleChip> : null}
                    </div>
                    <p className="text-[11.5px] text-text-muted-v4 mt-1 leading-snug">{m.summary}</p>
                    <p className="console-mono text-[10px] text-text-muted-v4 mt-2">
                      read={String(m.allowsReadTools)} · write={String(m.allowsWriteTools)} · mcp=
                      {String(m.allowsMcp)} · rounds≤{m.maxToolRoundsHint}
                    </p>
                  </button>
                );
              })}
            </div>
            {!plane?.modes?.length && planeBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-text-muted-v4" />
            ) : null}
          </div>

          <div className="console-split">
            <div className="console-panel p-3 space-y-2">
              <p className="text-[13px] font-semibold text-text-primary-v4">Live capacity</p>
              <div className="console-stat-strip !border-0 !mb-0 !p-0">
                <div className="stat">
                  <span className="label">Max</span>
                  <span className="value">{plane?.capacity?.maxConcurrent ?? '—'}</span>
                </div>
                <div className="stat">
                  <span className="label">In flight</span>
                  <span className="value">{plane?.capacity?.inFlight ?? '—'}</span>
                </div>
                <div className="stat">
                  <span className="label">Queued</span>
                  <span className="value">{plane?.capacity?.queued ?? '—'}</span>
                </div>
              </div>
              <p className="text-[11px] text-text-muted-v4">{plane?.capacity?.note}</p>
              <div className="console-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Circuit</th>
                      <th>State</th>
                      <th>Fails</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(plane?.capacity?.circuits || {}).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="text-text-muted-v4 text-[12px]">
                          No open circuits — healthy or idle.
                        </td>
                      </tr>
                    ) : (
                      Object.entries(plane?.capacity?.circuits || {}).map(([k, v]) => (
                        <tr key={k}>
                          <td className="console-mono">{k}</td>
                          <td>
                            <ConsoleChip tone={v.state === 'open' ? 'bad' : v.state === 'half_open' ? 'warn' : 'good'}>
                              {v.state}
                            </ConsoleChip>
                          </td>
                          <td className="tabular-nums">{v.failures}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="console-panel p-3 space-y-2">
              <p className="text-[13px] font-semibold text-text-primary-v4">Specialist mesh</p>
              <ul className="space-y-2">
                {(plane?.specialists || []).map((s) => (
                  <li key={s.id} className="border-b border-hairline pb-2 last:border-0">
                    <p className="text-[12.5px] font-medium text-text-primary-v4">{s.label}</p>
                    <p className="console-mono text-[10px] text-text-muted-v4">{s.id}</p>
                    <p className="text-[11px] text-text-muted-v4 mt-0.5 truncate">
                      {(s.preferredTools || []).slice(0, 5).join(' · ') || 'default tools'}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-text-muted-v4">
                Attempts:{' '}
                <span className="console-mono">
                  {(plane?.modelAttempts || []).join(', ') || '—'}
                </span>
              </p>
            </div>
          </div>

          {(plane?.honesty || []).length > 0 ? (
            <ul className="text-[11.5px] text-text-muted-v4 space-y-1 list-disc pl-4">
              {plane?.honesty?.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {tab === 'control' ? (
        <div className="console-panel p-3 space-y-3">
          <div>
            <p className="text-[13px] font-medium text-text-primary-v4">LiteLLM control plane</p>
            <p className="text-[12px] text-text-muted-v4 mt-1 leading-relaxed">
              Probe runs <span className="console-mono">GET /v1/models</span>. HTTP 401 is a master-key mismatch,
              not an outage. Fix under Provisioning, then Sync. Status writes use{' '}
              <span className="console-mono">operational</span> / <span className="console-mono">maintenance</span>{' '}
              (Play / Pause) — matching the table CHECK.
            </p>
          </div>

          {health ? (
            <div className="console-probe" data-tone={healthy ? 'good' : authBroken ? 'warn' : 'bad'}>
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
                None listed — authenticate, then Sync to fill inventory.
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
      ) : null}

      {tab === 'inventory' ? (
        <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />
      ) : null}

      {tab === 'related' ? (
        <div className="space-y-4">
          <div className="console-split">
            <div className="console-panel p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-text-primary-v4">SOPs (AI / agent)</p>
                <Link href="/admin/sops/" className="text-[11px] text-signal hover:underline">
                  Open SOP desk →
                </Link>
              </div>
              {sopsLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-text-muted-v4" />
              ) : sops.length === 0 ? (
                <p className="text-[12px] text-text-muted-v4">
                  No AI-tagged SOPs in <span className="console-mono">platform_sops</span> yet. Sync registry
                  from the SOP desk, or create category=ai.
                </p>
              ) : (
                <ul className="space-y-2">
                  {sops.map((s) => (
                    <li key={s.id} className="border-b border-hairline pb-2 last:border-0">
                      <p className="text-[12.5px] font-medium text-text-primary-v4">{s.title}</p>
                      <p className="console-mono text-[10px] text-text-muted-v4">{s.slug}</p>
                      {s.summary ? (
                        <p className="text-[11.5px] text-text-muted-v4 mt-0.5 leading-snug">{s.summary}</p>
                      ) : null}
                      <div className="flex flex-wrap gap-2 mt-1 text-[11px]">
                        <ConsoleChip>{s.category}</ConsoleChip>
                        {s.kb_slug ? (
                          <Link href={`/vaulthost/kb/${s.kb_slug}`} className="text-signal hover:underline">
                            KB · {s.kb_slug}
                          </Link>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="console-panel p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-text-primary-v4">Knowledge (KB)</p>
                <Link href="/vaulthost/kb?q=ai+gateway" className="text-[11px] text-signal hover:underline">
                  Browse KB →
                </Link>
              </div>
              <ul className="space-y-2">
                {kbHits.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/vaulthost/kb/${a.slug}`} className="text-[12.5px] font-medium text-signal hover:underline">
                      {a.title}
                    </Link>
                    <p className="text-[11px] text-text-muted-v4 mt-0.5 leading-snug">{a.excerpt}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="console-panel p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-text-primary-v4">
                Schema · <span className="console-mono font-normal">cloud_ai_providers</span>
              </p>
              <Link href="/admin/databases/" className="text-[11px] text-signal hover:underline">
                Managed DB inventory →
              </Link>
            </div>
            <div className="console-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Column</th>
                    <th>Type</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {AI_SCHEMA.map((row) => (
                    <tr key={row.column}>
                      <td className="console-mono text-text-primary-v4">{row.column}</td>
                      <td className="console-mono">{row.type}</td>
                      <td className="text-[12px]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-text-muted-v4">
              Play maps to <span className="console-mono">operational</span>; Pause maps to{' '}
              <span className="console-mono">maintenance</span>. Click any inventory row for live field detail.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
