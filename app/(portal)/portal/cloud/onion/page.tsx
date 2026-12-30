'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, Pencil, Plus, RefreshCw } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { CONTACT } from '@/lib/contact';
import { sanitizeServiceName, sanitizeTargetServiceId } from '@/lib/onion/inventory-shared';
import { ProductConnect } from '@/components/console/ProductConnect';

type CatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
};

type ServiceItem = {
  id: string;
  name: string;
  onionHostname: string | null;
  hostnameRecorded: boolean;
  hostnameValid: boolean;
  targetServiceId: string | null;
  inventoryStatus: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  liveReachable: null;
};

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

export default function OnionHostingPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backendTitle, setBackendTitle] = useState('Onion hosting inventory');
  const [backendDetail, setBackendDetail] = useState('');
  const [honesty, setHonesty] = useState('');
  const [plans, setPlans] = useState<CatalogPlan[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [formName, setFormName] = useState('');
  const [formTarget, setFormTarget] = useState('');
  const [ownedServers, setOwnedServers] = useState<Array<{ id: string; plan_name?: string; hostname?: string | null }>>([]);
  const [formError, setFormError] = useState('');
  const [checkout, setCheckout] = useState('');

  const selected = services.find((row) => row.id === selectedId) || null;

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/onion');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServices([]);
        setSelectedId(null);
        setError(apiError(json, 'Onion hosting requests could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.services) ? data.services : [];
      setServices(list);
      setBackendTitle(data.backend?.title || data.adapterTitle || 'Onion hosting inventory');
      setBackendDetail(data.backend?.detail || data.adapterDetail || '');
      setHonesty(data.honesty || '');
      setPlans(Array.isArray(data.catalog?.plans) ? data.catalog.plans : []);
      const purchases = await fetch('/api/portal/purchases');
      const purchasesJson = purchases.ok ? await purchases.json().catch(() => ({})) : {};
      setOwnedServers(Array.isArray(purchasesJson.services) ? purchasesJson.services : []);
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: ServiceItem) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setServices([]);
      setSelectedId(null);
      setError('Onion hosting requests could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/onion?id=${encodeURIComponent(id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Onion hosting detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.service) {
        setServices((prev) => prev.map((row) => (row.id === data.service.id ? data.service : row)));
      }
    } catch {
      setError('Onion hosting detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('id');
    void loadDesk(requested);
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) return;
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((row) =>
      [row.name, row.onionHostname, row.inventoryStatusLabel, row.runtimeStatusLabel, row.targetServiceId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [services, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    setCheckout('');
    try {
      const res = await fetch('/api/cloud/onion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase Onion Hosting Starter before filing a request.'));
        if (typeof json.checkout === 'string') setCheckout(json.checkout);
        return false;
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The onion hosting request was not completed.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The onion hosting request was not completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const validateForm = () => {
    const name = sanitizeServiceName(formName);
    if (!name) {
      setFormError('Service label must be 2–80 characters.');
      return null;
    }
    const target = sanitizeTargetServiceId(formTarget);
    if (formTarget.trim() && target === null) {
      setFormError('Target service id must be a UUID when provided.');
      return null;
    }
    return { name, targetServiceId: target || '' };
  };

  const createRequest = async (payload: { name: string; targetServiceId: string }) => {
    const result = await mutate({
      action: 'create',
      name: payload.name,
      target_service_id: payload.targetServiceId || undefined,
    });
    if (!result) return;
    setShowCreate(false);
    setFormError('');
    setNotice(
      `Request ${payload.name} was stored as pending staff fulfillment. No .onion hostname was generated.`,
    );
    await loadDesk((result as { service?: ServiceItem }).service?.id);
  };

  const updateRequest = async (payload: { id: string; name: string; targetServiceId: string }) => {
    const result = await mutate({
      action: 'update',
      id: payload.id,
      name: payload.name,
      target_service_id: payload.targetServiceId,
    });
    if (!result) return;
    setShowEdit(false);
    setFormError('');
    setNotice(`Request ${payload.name} was updated. Hostname and live status stay staff-controlled.`);
    await loadDesk(payload.id);
  };

  const disableRequest = async (id: string) => {
    const result = await mutate({ action: 'disable', id });
    if (!result) return;
    setNotice('The onion hosting request was disabled on this account. This does not tear down a Tor hidden service.');
    await loadDesk(id);
  };

  const openCreate = () => {
    setFormName('');
    setFormTarget('');
    setFormError('');
    setShowCreate(true);
  };

  const openEdit = () => {
    if (!selected) return;
    setFormName(selected.name);
    setFormTarget(selected.targetServiceId || '');
    setFormError('');
    setShowEdit(true);
  };

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Onion hosting"
        description="File a staff-fulfilled onion hosting request for this account. A .onion hostname appears only after it is recorded. This desk does not generate addresses, operate Tor, or publish an anonymity SLA."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Onion hosting' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk()} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> File request
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="onion" resource={selected?.name} />

      <ConsoleStatStrip
        items={[
          { label: 'Requests', value: services.length },
          { label: 'Hostnames recorded', value: services.filter((row) => row.hostnameRecorded).length },
          { label: 'Live reachability', value: 'Not probed' },
          { label: 'Fulfillment', value: 'Staff' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface px-4 py-3">
        <p className="text-xs font-semibold text-text-primary-v4">{backendTitle}</p>
        <p className="text-[11px] text-text-secondary-v4 mt-1 leading-relaxed">
          {backendDetail || 'Loading adapter status…'}
        </p>
        {honesty ? <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">{honesty}</p> : null}
        <p className="text-[11px] text-text-muted-v4 mt-1 leading-relaxed">
          Fulfillment is manual. Track the request here, then open{' '}
          <Link href="/portal/support" className="text-signal">
            portal support
          </Link>{' '}
          if you need a hostname recorded or a request reviewed. {CONTACT.email.support} · {CONTACT.phone.primary}
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
          {checkout ? (
            <>
              {' '}
              <Link href={checkout} className="underline">
                View privacy plans
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs text-green-300">{notice}</div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-3">
          <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter requests" />
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-8 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading requests
            </div>
          ) : filtered.length === 0 ? (
            <ConsoleEmpty
              title={services.length === 0 ? 'No onion hosting requests on this account' : 'No requests match this filter'}
              hint="File a request after Onion Hosting Starter is on the account. Empty inventory is not a live hidden-service fleet with zero circuits."
              action={
                services.length === 0 ? (
                  <ConsoleBtn variant="primary" onClick={openCreate}>
                    File request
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
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-0.5">
                    {row.hostnameRecorded ? row.onionHostname : 'Hostname not recorded'}
                  </p>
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
            <ConsoleEmpty
              title="Select a request"
              hint="Choose a stored request to review staff status, the recorded hostname if one exists, and the optional target service id."
            />
          ) : (
            <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary-v4">{selected.name}</h2>
                  <p className="text-[11px] font-mono text-text-muted-v4 mt-1">
                    {selected.hostnameRecorded ? selected.onionHostname : 'Hostname not recorded'}
                  </p>
                  <p className="text-[11px] text-text-secondary-v4 mt-1">
                    {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ConsoleBtn onClick={() => void copyText('id', selected.id)}>
                    <Copy className="h-3.5 w-3.5" /> {copied === 'id' ? 'Copied ID' : 'Copy ID'}
                  </ConsoleBtn>
                  {selected.hostnameRecorded && selected.onionHostname ? (
                    <ConsoleBtn onClick={() => void copyText('host', selected.onionHostname || '')}>
                      <Copy className="h-3.5 w-3.5" /> {copied === 'host' ? 'Copied hostname' : 'Copy hostname'}
                    </ConsoleBtn>
                  ) : null}
                  <ConsoleBtn onClick={openEdit} disabled={busy || selected.inventoryStatus === 'disabled'}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </ConsoleBtn>
                  <ConsoleBtn
                    variant="danger"
                    disabled={busy || selected.inventoryStatus === 'disabled'}
                    onClick={() => {
                      if (window.confirm(`Disable request ${selected.name} on this account?`)) {
                        void disableRequest(selected.id);
                      }
                    }}
                  >
                    Disable
                  </ConsoleBtn>
                </div>
              </div>
              {detailLoading ? (
                <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading request detail
                </div>
              ) : null}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-text-muted-v4">Recorded hostname</dt>
                  <dd className="font-mono text-text-primary-v4">
                    {selected.hostnameRecorded ? selected.onionHostname : 'Not recorded yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Target service id</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.targetServiceId || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Provider field</dt>
                  <dd className="font-mono text-text-primary-v4">{selected.provider}</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Live reachability</dt>
                  <dd className="text-text-secondary-v4">Not probed</dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Updated</dt>
                  <dd className="font-mono text-text-primary-v4">
                    {selected.updatedAt ? new Date(selected.updatedAt).toLocaleString('en-IN') : 'Not recorded'}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted-v4">Created</dt>
                  <dd className="font-mono text-text-primary-v4">
                    {selected.createdAt ? new Date(selected.createdAt).toLocaleString('en-IN') : 'Not recorded'}
                  </dd>
                </div>
              </dl>
              <p className="text-[11px] text-text-muted-v4 leading-relaxed">
                Need fulfillment or a hostname recorded? Open{' '}
                <Link href="/portal/support" className="text-signal">
                  portal support
                </Link>
                . {CONTACT.email.support}
              </p>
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
              const parsed = validateForm();
              if (!parsed) return;
              if (showEdit && selected) {
                void updateRequest({ id: selected.id, ...parsed });
                return;
              }
              void createRequest(parsed);
            }}
          >
            <h3 className="text-sm font-semibold text-text-primary-v4">
              {showEdit ? 'Update request' : 'File an onion hosting request'}
            </h3>
            <p className="text-[11px] text-text-muted-v4">
              This stores a staff-fulfilled request. It does not generate a .onion address or attach a live Tor daemon
              from the browser.
            </p>
            {formError ? <p className="text-xs text-red-300">{formError}</p> : null}
            <label className="block text-xs text-text-secondary-v4">
              Service label
              <input
                value={formName}
                onChange={(event) => setFormName(event.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
                placeholder="Customer portal ingress"
              />
            </label>
            <label className="block text-xs text-text-secondary-v4">
              Target server (optional)
              <select
                value={formTarget}
                onChange={(event) => setFormTarget(event.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-ink px-3 py-2 text-xs text-text-primary-v4"
              >
                <option value="">No linked server</option>
                {ownedServers.map((server) => (
                  <option key={server.id} value={server.id}>
                    {server.plan_name || 'Server'} · {server.hostname || server.id}
                  </option>
                ))}
              </select>
            </label>
            {plans.length > 0 ? (
              <p className="text-[11px] text-text-muted-v4">
                Catalog:{' '}
                {plans.map((plan) => `${plan.name} ${formatInr(plan.monthlyPaise)}/mo`).join(' · ')}
              </p>
            ) : null}
            <p className="text-[11px] text-text-muted-v4">
              Need a plan first?{' '}
              <Link href="/vaulthost/pricing?category=privacy" className="text-signal">
                View privacy plans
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
                {busy ? 'Saving…' : showEdit ? 'Save' : 'File request'}
              </ConsoleBtn>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
