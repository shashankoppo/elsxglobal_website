'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  sanitizeCacheTtl,
  sanitizeOriginUrl,
  sanitizePolicyDomain,
  sanitizePolicyName,
} from '@/lib/cdn/inventory';

const DESK_WORKFLOW_ID = 'cache';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
};

type PolicyItem = {
  id: string;
  name: string;
  domain: string | null;
  originUrl: string | null;
  cacheTtlSeconds: number;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
};

type PendingMutation =
  | {
      action: 'create';
      name: string;
      domain: string;
      originUrl: string;
      cacheTtlSeconds: number;
      intentId: string;
    }
  | {
      action: 'update';
      id: string;
      name: string;
      domain: string;
      originUrl: string;
      cacheTtlSeconds: number;
      status: string;
      intentId: string;
    }
  | { action: 'delete'; id: string; intentId: string };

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

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

export default function PortalCdnPage() {
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('CDN policy inventory');
  const [backendDetail, setBackendDetail] = useState('');
  const [honesty, setHonesty] = useState('');
  const [plans, setPlans] = useState<CatalogPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDomain, setFormDomain] = useState('');
  const [formOrigin, setFormOrigin] = useState('');
  const [formTtl, setFormTtl] = useState('3600');
  const [formStatus, setFormStatus] = useState('draft');
  const [formError, setFormError] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = policies.find((row) => row.id === selectedId) || null;

  const loadDesk = useCallback(async (keepId?: string | null, silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/cdn', { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPolicies([]);
        setSelectedId(null);
        setError(apiError(json, 'CDN policies could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.policies) ? data.policies : [];
      setPolicies(list);
      setBackendTitle(data.backend?.title || 'CDN policy inventory');
      setBackendDetail(data.backend?.detail || '');
      setHonesty(data.honesty || '');
      setPlans(Array.isArray(data.catalog?.plans) ? data.catalog.plans : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: PolicyItem) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setPolicies([]);
      setSelectedId(null);
      setError('CDN policies could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/cdn?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'CDN policy detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.policy) {
        setPolicies((prev) => prev.map((row) => (row.id === data.policy.id ? data.policy : row)));
      }
    } catch {
      setError('CDN policy detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: '/portal/cloud/cdn',
    onRemoteChange: () => {
      void loadDesk(undefined, true);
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
      [row.name, row.domain, row.originUrl, row.inventoryStatusLabel, row.runtimeStatusLabel]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [policies, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>, confirmationToken?: string, intentId?: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/cdn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options: confirmationToken || intentId ? { confirmationToken, intentId } : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a CDN plan before recording a policy.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The CDN policy request was not completed.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The CDN policy request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createPolicy = async (
    payload: { name: string; domain: string; originUrl: string; cacheTtlSeconds: number },
    confirmationToken?: string,
    intentId?: string,
  ) => {
    const result = await mutate(
      {
        action: 'create',
        name: payload.name,
        domain: payload.domain || undefined,
        origin_url: payload.originUrl || undefined,
        cache_ttl_seconds: payload.cacheTtlSeconds,
      },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'create', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowCreate(false);
    setFormError('');
    setNotice(`Policy ${payload.name} was stored. Open /c/${payload.name}/ to cache that origin on this deployment.`);
    await loadDesk((result as { policy?: PolicyItem }).policy?.id);
  };

  const updatePolicy = async (
    payload: {
      id: string;
      name: string;
      domain: string;
      originUrl: string;
      cacheTtlSeconds: number;
      status: string;
    },
    confirmationToken?: string,
    intentId?: string,
  ) => {
    const result = await mutate(
      {
        action: 'update',
        id: payload.id,
        name: payload.name,
        domain: payload.domain,
        origin_url: payload.originUrl,
        cache_ttl_seconds: payload.cacheTtlSeconds,
        status: payload.status,
      },
      confirmationToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'update', ...payload, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setShowEdit(false);
    setFormError('');
    setNotice(`Policy ${payload.name} was updated. /c/${payload.name}/ answers on this deployment.`);
    await loadDesk(payload.id);
  };

  const deletePolicy = async (id: string, confirmationToken?: string, intentId?: string) => {
    const result = await mutate({ action: 'delete', id }, confirmationToken, intentId);
    if (result && typeof result === 'object' && 'pending' in result && result.pending) {
      setPending({ action: 'delete', id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice('CDN policy deleted. Empty stays empty until another policy is stored.');
    await loadDesk(null);
  };

  const fleetNotice = async (action: 'purge' | 'analytics') => {
    setBusy(true);
    try {
      const res = await fetch('/api/cloud/cdn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: selected?.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(apiError(json, action === 'purge' ? 'The cache was not purged.' : 'A live CDN adapter is not attached. Nothing was changed.'));
        return;
      }
      setNotice(action === 'purge' ? 'In-process cache purged for this policy.' : 'CDN action finished.');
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
    const domain = sanitizePolicyDomain(formDomain);
    if (domain === null) {
      setFormError('Domain must be a hostname such as cdn.example.com.');
      return null;
    }
    const originUrl = sanitizeOriginUrl(formOrigin);
    if (originUrl === null) {
      setFormError('Origin URL must be an http or https address.');
      return null;
    }
    const ttl = sanitizeCacheTtl(formTtl);
    if (ttl === null || ttl === undefined) {
      setFormError('Cache TTL must be a whole number between 60 and 86400.');
      return null;
    }
    if (requireStatus && formStatus !== 'draft' && formStatus !== 'disabled') {
      setFormError('Status can be draft or disabled on this desk.');
      return null;
    }
    return {
      name,
      domain: domain || '',
      originUrl: originUrl || '',
      cacheTtlSeconds: ttl,
      status: formStatus,
    };
  };

  const openCreate = () => {
    setFormName('');
    setFormDomain('');
    setFormOrigin('');
    setFormTtl('3600');
    setFormStatus('draft');
    setFormError('');
    setShowCreate(true);
  };

  const openEdit = () => {
    if (!selected) return;
    setFormName(selected.name);
    setFormDomain(selected.domain || '');
    setFormOrigin(selected.originUrl || '');
    setFormTtl(String(selected.cacheTtlSeconds || 3600));
    setFormStatus(selected.inventoryStatus === 'disabled' ? 'disabled' : 'draft');
    setFormError('');
    setShowEdit(true);
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="VaultCDN"
        description="Store origin and TTL. Cache answers at /c/<policy>/ on this deployment. Hit rates and PoP maps stay unpublished."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'VaultCDN' },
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

      <ProductConnect product="cdn" resource={selected?.name} />

      <ProviderStatusBanner
        connected={false}
        provider="edge-cdn"
        detail="The edge-cdn adapter is STATUS later. Stored origins cache at /c/<policy>/ on this deployment."
      />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <HonestMeter label="Policies" value={policies.length} />
        <HonestMeter label="Cache hit rate" value={null} />
        <HonestMeter label="PoPs" value={null} />
        <HonestMeter label="Bandwidth" value={null} unavailable="Unmetered" />
      </div>

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">Single-deployment origin</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          This deployment caches the stored origin at /c/&lt;policy&gt;/. Inventory cacheHitRate is null and pops is null.
          A global PoP map is not published.
        </p>
      </div>

      <ConsoleStatStrip
        items={[
          { label: 'Live sync', value: live ? 'connected' : 'reconnecting', tone: live ? 'good' : 'warn' },
          { label: 'Cache path', value: '/c/<policy>/' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backendDetail || 'Loading adapter status…'}
        </p>
        {honesty ? <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{honesty}</p> : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter policies" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading policies
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={policies.length === 0 ? 'No CDN policies on this account' : 'No policies match this filter'}
              hint="Record a policy after a CDN plan is on the account. Empty stays empty. Cache answers at /c/<policy>/ after a policy is stored."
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
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-0.5">{row.domain || 'Domain not recorded'}</p>
                  <p className="text-[11px] text-text-muted-v4 mt-0.5">
                    {row.inventoryStatusLabel} · {row.runtimeStatusLabel}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!selected ? (
            <ConsoleEmpty title="Select a policy" hint="Choose a stored policy to review domain, origin, and TTL fields." />
          ) : (
            <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary-v4">{selected.name}</h2>
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-1">{selected.domain || 'Domain not recorded'}</p>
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
                  <dt className="text-text-muted-v4">Origin</dt>
                  <dd className="font-mono text-text-primary-v4 break-all">{selected.originUrl || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Cache TTL</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.cacheTtlSeconds}s stored intent</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Provider field</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.provider}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Cache hit rate</dt>
                  <dd className="text-text-secondary-v4">Unavailable</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">PoP map</dt>
                  <dd className="text-text-secondary-v4">Unavailable — pops is null</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Updated</dt>
                  <dd className="font-mono text-text-primary-v4">
                    {selected.updatedAt ? new Date(selected.updatedAt).toLocaleString('en-IN') : 'Not recorded'}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/c/${encodeURIComponent(selected.name)}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-lg border border-hairline px-3 py-1.5 text-xs text-signal"
                >
                  Open /c/{selected.name}/
                </a>
                <ConsoleBtn onClick={() => void fleetNotice('purge')} disabled={busy}>
                  Purge cache
                </ConsoleBtn>
                <ConsoleBtn onClick={() => void fleetNotice('analytics')} disabled={busy}>
                  Analytics unavailable
                </ConsoleBtn>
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
              This stores origin and TTL on the account. Cache answers at {'/c/<policy>/'} on this deployment. Hit rates and PoP maps stay unpublished.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Policy name
              <input
                value={formName}
                onChange={(event) => setFormName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Marketing site cache"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Domain (optional)
              <input
                value={formDomain}
                onChange={(event) => setFormDomain(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="cdn.example.com"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Origin URL (optional)
              <input
                value={formOrigin}
                onChange={(event) => setFormOrigin(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="https://origin.example.com"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Cache TTL seconds
              <input
                value={formTtl}
                onChange={(event) => setFormTtl(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="3600"
              />
            </label>
            {showEdit ? (
              <label className="block text-xs text-text-secondary-v4">
                Inventory status
                <select
                  value={formStatus}
                  onChange={(event) => setFormStatus(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                >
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
              <Link href="/vaulthost/pricing?category=cdn" className="text-signal">
                View CDN plans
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

      {gatewayOpen && gatewayResult ? (
        <ActionConfirmationModal
          isOpen={gatewayOpen}
          result={gatewayResult}
          onClose={() => setGatewayOpen(false)}
          onConfirmTier1={async (token) => {
            if (pending?.action === 'create') {
              await createPolicy(pending, token, pending.intentId);
            }
            if (pending?.action === 'update') {
              await updatePolicy(pending, token, pending.intentId);
            }
            if (pending?.action === 'delete') {
              await deletePolicy(pending.id, token, pending.intentId);
            }
            setGatewayOpen(false);
          }}
          onVerifyTier2={async () => undefined}
        />
      ) : null}
    </div>
  );
}
