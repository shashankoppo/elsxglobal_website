'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  sanitizeMode,
  sanitizePolicyName,
  sanitizeRuleset,
  sanitizeTargetDomain,
} from '@/lib/waf/inventory';

const DESK_WORKFLOW_ID = 'waf';

const WAF_DESK_PATH = '/portal/cloud/waf';
const WAF_HONESTY =
  'Detect or block policies inspect public /c/ and /w/ requests on this deployment. Rule hits and blocked-attack counts stay unpublished. Empty stays empty.';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
};

type RuleItem = {
  id: string;
  policyId: string;
  name: string;
  ruleset: string;
  mode: string;
  expression: string;
  hits: null;
  blocked: null;
};

type PolicyItem = {
  id: string;
  name: string;
  mode: string;
  modeLabel: string;
  ruleset: string;
  rulesetLabel: string;
  targetDomain: string | null;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  hits: null;
  blocked: null;
  rules: RuleItem[];
};

type GatewayTokens = { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string }; checkout?: string };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

export default function PortalWafPage() {
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('WAF policy inventory');
  const [plans, setPlans] = useState<CatalogPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDomain, setFormDomain] = useState('');
  const [formMode, setFormMode] = useState('detect');
  const [formRuleset, setFormRuleset] = useState('owasp_core');
  const [inspectUrl, setInspectUrl] = useState('');
  const [inspectUserAgent, setInspectUserAgent] = useState('');
  const [inspectBody, setInspectBody] = useState('');
  const [inspectResult, setInspectResult] = useState<{ action: string; rule: string; honesty: string } | null>(null);
  const [inspectEvents, setInspectEvents] = useState<Array<{ id: string; at: string; action: string; rule: string; url: string }>>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [formStatus, setFormStatus] = useState('active');
  const [formError, setFormError] = useState('');
  const gateway = useLeafGatewayConfirm();

  const selected = policies.find((row) => row.id === selectedId) || null;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/waf', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPolicies([]);
        setSelectedId(null);
        setError(apiError(json, 'WAF policies could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.policies) ? data.policies : [];
      setPolicies(list);
      setBackendTitle(data.backend?.title || 'WAF policy inventory');
      setPlans(Array.isArray(data.catalog?.plans) ? data.catalog.plans : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: PolicyItem) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
      setLoadedOnce(true);
    } catch {
      setPolicies([]);
      setSelectedId(null);
      setError('WAF policies could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/waf?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'WAF policy detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.policy) {
        setPolicies((prev) => prev.map((row) => (row.id === data.policy.id ? data.policy : row)));
      }
    } catch {
      setError('WAF policy detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: WAF_DESK_PATH,
    onRemoteChange: () => {
      void loadDesk().then(() => {
        const id = selectedIdRef.current;
        if (id) void loadDetail(id);
      });
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) return;
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter((row) =>
      [row.name, row.targetDomain, row.modeLabel, row.rulesetLabel, row.inventoryStatusLabel, row.runtimeStatusLabel]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [policies, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, tokens?: GatewayTokens, retry?: (next: GatewayTokens) => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/waf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withGatewayOptions(payload, tokens)),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a WAF plan before recording a policy.'));
        return false;
      }
      if (retry && gateway.capture(json, retry)) {
        return { pending: true as const };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The WAF policy request was not completed.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The WAF policy request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createPolicy = async (
    payload: { name: string; mode: string; ruleset: string; targetDomain: string },
    tokens?: GatewayTokens,
  ) => {
    const result = await mutate(
      {
        action: 'create',
        name: payload.name,
        mode: payload.mode,
        ruleset: payload.ruleset,
        target_domain: payload.targetDomain || undefined,
      },
      tokens,
      (next) => createPolicy(payload, next),
    );
    if (result && typeof result === 'object' && 'pending' in result && result.pending) return;
    if (!result) return;
    setShowCreate(false);
    setFormError('');
    setNotice(`Policy ${payload.name} was stored. Active policies inspect /c/ and /w/ on this deployment. Hits stay unpublished.`);
    await loadDesk((result as { policy?: PolicyItem }).policy?.id);
  };

  const updatePolicy = async (
    payload: {
      id: string;
      name: string;
      mode: string;
      ruleset: string;
      targetDomain: string;
      status: string;
    },
    tokens?: GatewayTokens,
  ) => {
    const result = await mutate(
      {
        action: 'update',
        id: payload.id,
        name: payload.name,
        mode: payload.mode,
        ruleset: payload.ruleset,
        target_domain: payload.targetDomain,
        status: payload.status,
      },
      tokens,
      (next) => updatePolicy(payload, next),
    );
    if (result && typeof result === 'object' && 'pending' in result && result.pending) return;
    if (!result) return;
    setShowEdit(false);
    setFormError('');
    setNotice(`Policy ${payload.name} was updated. Active policies inspect /c/ and /w/ on this deployment. Hits stay unpublished.`);
    await loadDesk(payload.id);
  };

  const deletePolicy = async (id: string, tokens?: GatewayTokens) => {
    const result = await mutate({ action: 'delete', id }, tokens, (next) => deletePolicy(id, next));
    if (result && typeof result === 'object' && 'pending' in result && result.pending) return;
    if (!result) return;
    setNotice('WAF policy deleted. Remaining active policies still inspect /c/ and /w/ on this deployment.');
    await loadDesk(null);
  };

  const inspectSample = async () => {
    if (!selected) return;
    const url = inspectUrl.trim();
    if (!url) {
      setError('A sample URL is required to inspect.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/waf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'inspect',
          id: selected.id,
          url,
          userAgent: inspectUserAgent,
          body: inspectBody,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInspectResult(null);
        setError(apiError(json, 'The sample request was not inspected.'));
        return;
      }
      const data = (json.data || json) as {
        decision?: { action?: string; rule?: string };
        honesty?: string;
      };
      const action = data.decision?.action || 'allow';
      const rule = data.decision?.rule || '';
      setInspectResult({
        action,
        rule,
        honesty: data.honesty || 'Inspect evaluates the stored policy mode. Hits stay unpublished.',
      });
      setInspectEvents((prev) =>
        [{ id: `${Date.now()}`, at: new Date().toISOString(), action, rule, url }, ...prev].slice(0, 20),
      );
      setNotice(`Inspect ${action}${rule ? `: ${rule}` : ''}.`);
    } catch {
      setError('The sample request was not inspected.');
    } finally {
      setBusy(false);
    }
  };

  const probeLive = async () => {
    const raw = inspectUrl.trim();
    if (!raw) {
      setError('A /c/ or /w/ URL is required to probe this deployment.');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(raw, window.location.origin);
    } catch {
      setError('Sample URL must be a valid URL or a /c/ or /w/ path.');
      return;
    }
    if (!parsed.pathname.startsWith('/c/') && !parsed.pathname.startsWith('/w/')) {
      setError('Live probe only calls /c/ or /w/ on this deployment.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch(parsed.toString(), { credentials: 'omit' });
      const body = await res.text();
      setNotice(`Live probe ${res.status}: ${body.slice(0, 180) || 'empty body'}`);
    } catch {
      setError('The /c/ or /w/ URL could not be reached.');
    } finally {
      setBusy(false);
    }
  };

  const fleetNotice = async (action: 'hits' | 'analytics') => {
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/waf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: selected?.id }),
      });
      const json = await res.json().catch(() => ({}));
      setNotice(apiError(json, 'Rule hits and blocked-attack counts are not published. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  };

  const validateForm = (requireStatus: boolean) => {
    const name = sanitizePolicyName(formName);
    if (!name) {
      setFormError('Policy name must be 2–80 characters.');
      return null;
    }
    const domain = sanitizeTargetDomain(formDomain);
    if (domain === null) {
      setFormError('Target domain must be a hostname such as app.example.com.');
      return null;
    }
    const mode = sanitizeMode(formMode);
    if (!mode) {
      setFormError('Mode must be detect or block.');
      return null;
    }
    const ruleset = sanitizeRuleset(formRuleset);
    if (!ruleset) {
      setFormError('Ruleset must be OWASP Core stored metadata.');
      return null;
    }
    if (requireStatus && formStatus !== 'active' && formStatus !== 'draft' && formStatus !== 'disabled') {
      setFormError('Status can be active, draft, or disabled on this desk.');
      return null;
    }
    return {
      name,
      mode,
      ruleset,
      targetDomain: domain || '',
      status: formStatus,
    };
  };

  const openCreate = () => {
    setFormName('');
    setFormDomain('');
    setFormMode('detect');
    setFormRuleset('owasp_core');
    setFormStatus('active');
    setFormError('');
    setShowCreate(true);
  };

  const openEdit = () => {
    if (!selected) return;
    setFormName(selected.name);
    setFormDomain(selected.targetDomain || '');
    setFormMode(selected.mode === 'block' ? 'block' : 'detect');
    setFormRuleset(selected.ruleset || 'owasp_core');
    setFormStatus(selected.inventoryStatus === 'disabled' ? 'disabled' : 'active');
    setFormError('');
    setShowEdit(true);
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="VaultWAF"
        description={WAF_HONESTY}
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'VaultWAF' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Record policy
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="waf" resource={selected?.name} />

      <ProviderStatusBanner
        connected={false}
        provider="edge-waf"
        detail="The edge-waf adapter is STATUS later. Active policies inspect public /c/ and /w/ requests on this deployment."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Policies" value={loadedOnce ? policies.length : null} />
        <HonestMeter label="Rule hits" value={null} />
        <HonestMeter label="Blocked attacks" value={null} />
        <HonestMeter label="Requests" value={null} unavailable="Unmetered" />
      </div>

      <ConsoleStatStrip
        items={[
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
          { label: 'Inspect path', value: '/c/ and /w/' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">{WAF_HONESTY}</p>
      </div>

      {error ? (
        <div className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          <p>{error}</p>
          <p className="text-text-muted-v4">The WAF desk stayed on this page. Retry the list request or switch tabs.</p>
          <ConsoleBtn onClick={() => void loadDesk()}>Retry</ConsoleBtn>
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter policies" />
          {loading && !loadedOnce ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading policies
            </div>
          ) : error && policies.length === 0 ? (
            <ConsoleEmpty
              title="WAF policies could not be loaded"
              hint="Retry the list request. A failed load is not an empty WAF inventory."
              action={
                <ConsoleBtn onClick={() => void loadDesk()}>Retry</ConsoleBtn>
              }
            />
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={policies.length === 0 ? 'No WAF policies on this account' : 'No policies match this filter'}
              hint="Record a policy after a WAF plan is on the account. Empty is not a live WAF with zero blocked attacks."
              action={
                policies.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={openCreate}>
                    Record policy
                  </ConsoleBtn>
                ) : null
              }
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full text-left p-3 rounded-xl border ${
                    selectedId === row.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                  }`}
                >
                  <p className="text-sm font-semibold truncate text-text-primary-v4">{row.name}</p>
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-0.5">{row.targetDomain || 'Domain not recorded'}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-0.5">
                    {row.modeLabel} · {row.inventoryStatusLabel} · {row.runtimeStatusLabel}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a policy" hint="Choose a stored policy to review mode, ruleset metadata, and stored rules." />
          ) : (
            <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary-v4">{selected.name}</h2>
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-1">{selected.targetDomain || 'Domain not recorded'}</p>
                  <p className="text-[11px] text-text-secondary-v4 mt-1">
                    {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                    <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                  </ConsoleBtn>
                  <ConsoleBtn onClick={openEdit} disabled={busy}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </ConsoleBtn>
                  <ConsoleBtn
                    variant="danger"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete policy ${selected.name}?`)) {
                        void deletePolicy(selected.id);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </ConsoleBtn>
                </div>
              </div>
              {detailLoading ? (
                <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading policy detail
                </div>
              ) : null}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-text-muted-v4">Mode</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.modeLabel}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Ruleset</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.rulesetLabel}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Provider field</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.provider}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Rule hits</dt>
                  <dd className="text-text-secondary-v4">Unavailable</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Blocked attacks</dt>
                  <dd className="text-text-secondary-v4">Unavailable</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Updated</dt>
                  <dd className="font-mono text-text-primary-v4">
                    {selected.updatedAt ? new Date(selected.updatedAt).toLocaleString('en-IN') : 'Not recorded'}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="text-xs font-semibold text-text-primary-v4 mb-2">Stored rules</p>
                {(selected.rules || []).length === 0 ? (
                  <p className="text-[11px] text-text-muted-v4">No ruleset metadata is stored on this policy.</p>
                ) : (
                  <ul className="space-y-2">
                    {(selected.rules || []).map((rule) => (
                      <li key={rule.id} className="rounded-lg border border-hairline px-3 py-2 text-xs">
                        <p className="font-semibold text-text-primary-v4">{rule.name}</p>
                        <p className="font-mono text-text-muted-v4 mt-0.5">{rule.expression}</p>
                        <p className="text-text-secondary-v4 mt-0.5">Hits unavailable · blocked attacks unpublished</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <ConsoleBtn
                  disabled={busy || selected.mode === 'detect'}
                  onClick={() =>
                    void updatePolicy({
                      id: selected.id,
                      name: selected.name,
                      mode: 'detect',
                      ruleset: selected.ruleset,
                      targetDomain: selected.targetDomain || '',
                      status: selected.inventoryStatus,
                    })
                  }
                >
                  Detect
                </ConsoleBtn>
                <ConsoleBtn
                  disabled={busy || selected.mode === 'block'}
                  onClick={() =>
                    void updatePolicy({
                      id: selected.id,
                      name: selected.name,
                      mode: 'block',
                      ruleset: selected.ruleset,
                      targetDomain: selected.targetDomain || '',
                      status: selected.inventoryStatus,
                    })
                  }
                >
                  Block
                </ConsoleBtn>
                {selected.inventoryStatus === 'active' ? (
                  <ConsoleBtn
                    disabled={busy}
                    onClick={() =>
                      void updatePolicy({
                        id: selected.id,
                        name: selected.name,
                        mode: selected.mode,
                        ruleset: selected.ruleset,
                        targetDomain: selected.targetDomain || '',
                        status: 'disabled',
                      })
                    }
                  >
                    Disable
                  </ConsoleBtn>
                ) : (
                  <ConsoleBtn
                    variant="primary"
                    disabled={busy}
                    onClick={() =>
                      void updatePolicy({
                        id: selected.id,
                        name: selected.name,
                        mode: selected.mode,
                        ruleset: selected.ruleset,
                        targetDomain: selected.targetDomain || '',
                        status: 'active',
                      })
                    }
                  >
                    Enable
                  </ConsoleBtn>
                )}
              </div>
              <div className="space-y-2">
                <label className="block text-xs text-text-primary-v4">
                  Sample URL
                  <input
                    value={inspectUrl}
                    onChange={(e) => setInspectUrl(e.target.value)}
                    placeholder="https://www.elsxglobal.com/w/sample/?q=1%3D1"
                    className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                  />
                </label>
                <label className="block text-xs text-text-primary-v4">
                  User agent
                  <input
                    value={inspectUserAgent}
                    onChange={(e) => setInspectUserAgent(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                  />
                </label>
                <label className="block text-xs text-text-primary-v4">
                  Body
                  <textarea
                    value={inspectBody}
                    onChange={(e) => setInspectBody(e.target.value)}
                    className="mt-1 h-20 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn onClick={() => void inspectSample()} disabled={busy || !inspectUrl.trim()}>
                    Inspect sample
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void probeLive()} disabled={busy || !inspectUrl.trim()}>
                    Probe /c/ or /w/
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void fleetNotice('hits')} disabled={busy}>
                    Hits unavailable
                  </ConsoleBtn>
                  <ConsoleBtn onClick={() => void fleetNotice('analytics')} disabled={busy}>
                    Analytics unavailable
                  </ConsoleBtn>
                </div>
                {inspectResult ? (
                  <div className="rounded-lg border border-hairline px-3 py-2 text-xs">
                    <p className="font-semibold text-text-primary-v4">Decision {inspectResult.action}</p>
                    <p className="text-text-secondary-v4 mt-0.5">{inspectResult.rule || 'No rule matched'}</p>
                    <p className="text-text-muted-v4 mt-0.5">{inspectResult.honesty}</p>
                  </div>
                ) : (
                  <p className="text-[11px] text-text-muted-v4">No inspect decision in this session. Empty stays empty.</p>
                )}
                {inspectEvents.length === 0 ? null : (
                  <ul className="space-y-1 text-[11px] text-text-secondary-v4">
                    {inspectEvents.map((row) => (
                      <li key={row.id}>
                        {row.at.slice(11, 19)} {row.action}
                        {row.rule ? ` · ${row.rule}` : ''} · {row.url}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreate || showEdit ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            className="w-full max-w-md rounded-2xl border border-hairline bg-ink-surface p-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const parsed = validateForm(showEdit);
              if (!parsed) return;
              if (showEdit && selected) {
                void updatePolicy({ id: selected.id, ...parsed });
                return;
              }
              void createPolicy(parsed);
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">{showEdit ? 'Update policy' : 'Record a policy'}</h3>
            <p className="text-[11px] text-text-muted-v4">
              This stores detect or block intent on the account. Active policies inspect /c/ and /w/ on this deployment. Rule hits stay unpublished.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Policy name
              <input
                value={formName}
                onChange={(event) => setFormName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Marketing site WAF"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Target domain (optional)
              <input
                value={formDomain}
                onChange={(event) => setFormDomain(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="app.example.com"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Mode
              <select
                value={formMode}
                onChange={(event) => setFormMode(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                <option value="detect">Detect (stored intent)</option>
                <option value="block">Block (stored intent)</option>
              </select>
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Ruleset metadata
              <select
                value={formRuleset}
                onChange={(event) => setFormRuleset(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                <option value="owasp_core">OWASP Core ruleset metadata</option>
              </select>
            </label>
            {showEdit ? (
              <label className="block text-xs text-text-secondary-v4">
                Inventory status
                <select
                  value={formStatus}
                  onChange={(event) => setFormStatus(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
            ) : null}
            {plans.length > 0 ? (
              <p className="text-[11px] text-text-muted-v4">
                Catalog:{' '}
                {plans.map((plan) => `${plan.name} ${formatInr(plan.monthlyPaise)}/mo`).join(' · ')}
              </p>
            ) : null}
            <p className="text-[11px] text-text-muted-v4">
              Need a plan first?{' '}
              <Link href="/vaulthost/pricing?category=waf" className="text-signal">
                View WAF plans
              </Link>
              . Support: {CONTACT.email.support}.
            </p>
            <div className="flex justify-end gap-2">
              <ConsoleBtn
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setShowEdit(false);
                }}
              >
                Cancel
              </ConsoleBtn>
              <ConsoleBtn variant="primary" type="submit" disabled={busy}>
                {busy ? 'Saving…' : showEdit ? 'Save' : 'Record'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}

      {gateway.modal}
    </div>
  );
}
