'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, useAutoDesk } from './desk-kit';
import {
  formatPlanInr,
  groupPlans,
  PLAN_CATEGORY_LABELS,
  summarizePlans,
} from '@/lib/admin/planDesk';
import { Loader2, Plus, RefreshCw } from 'lucide-react';

type Plan = Record<string, unknown>;

export function PlansDesk({
  plans,
  actionLoading,
  deletePlan,
  showToast,
  onRefresh,
}: {
  plans: Plan[];
  actionLoading: string | null;
  deletePlan: (id: string) => void;
  showToast: (t: 'success' | 'error', m: string) => void;
  onRefresh: () => void;
}) {
  const [rows, setRows] = useState<Plan[]>(plans);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [visibility, setVisibility] = useState<'sellable' | 'all' | 'retired'>('all');
  const [revisions, setRevisions] = useState<Array<Record<string, unknown>>>([]);
  const [revisionPlan, setRevisionPlan] = useState('');

  const loadPlans = async () => {
    const res = await adminFetch('list-plans', {});
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = (json as { error?: string }).error || 'Could not load plans';
      setLoadError(message);
      showToast('error', message);
      return;
    }
    setLoadError(null);
    setRows(((json as { data?: Plan[] }).data) || []);
    onRefresh();
  };

  useEffect(() => {
    if (plans.length) setRows(plans);
  }, [plans]);

  useEffect(() => {
    void loadPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    return rows.filter((plan) => {
      if (visibility === 'sellable' && (plan.retired || plan.is_active === false)) return false;
      if (visibility === 'retired' && !plan.retired && plan.is_active !== false) return false;
      if (category !== 'all' && String(plan.category || plan.tier) !== category) return false;
      const hay = `${plan.id} ${plan.name} ${plan.tier} ${plan.category} ${plan.short_description}`.toLowerCase();
      return !query || hay.includes(query.toLowerCase());
    });
  }, [rows, query, category, visibility]);

  const desk = useAutoDesk(filtered, 'plans', { source: rows, skip: ['category'] });
  const groups = groupPlans(desk.filtered);
  const stats = useMemo(() => summarizePlans(rows), [rows]);
  const categories = useMemo(() => {
    const set = new Set(rows.map((p) => String(p.category || p.tier || 'custom')));
    return ['all', ...[...set].sort()];
  }, [rows]);

  const toggleActive = async (plan: Plan) => {
    if (plan.missing_from_db) {
      setEditing(plan);
      return;
    }
    const res = await adminFetch('save-plan', {
      ...plan,
      is_active: plan.is_active === false,
      price_monthly: Number(plan.price_monthly) || 0,
      price_annual: Number(plan.price_annual) || 0,
      features: Array.isArray(plan.features) ? plan.features : [],
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast('error', (body as { error?: string }).error || 'Could not update plan');
      return;
    }
    showToast('success', plan.is_active === false ? 'Plan enabled' : 'Plan disabled');
    await loadPlans();
  };

  const savePlan = async () => {
    if (!editing) return;
    setSaving(true);
    const features = typeof editing.features === 'string' ? String(editing.features).split('\n').filter(Boolean) : editing.features || [];
    const res = await adminFetch('save-plan', {
      ...editing,
      features,
      price_monthly: Number(editing.price_monthly) || 0,
      price_annual: Number(editing.price_annual) || 0,
      sort_order: Number(editing.sort_order) || 0,
    });
    if (res.ok) {
      showToast('success', editing.missing_from_db ? 'Plan written into the catalog' : 'Plan saved');
      setEditing(null);
      await loadPlans();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || 'Save failed');
    }
    setSaving(false);
  };

  const syncEnterpriseCatalog = async () => {
    setSyncing(true);
    const res = await adminFetch('sync-catalog-plans', {});
    const data = await res.json().catch(() => ({}));
    setSyncing(false);
    if (res.ok) {
      showToast('success', (data as { message?: string }).message || 'Catalog synced from the plan registry');
      await loadPlans();
    } else {
      showToast('error', (data as { error?: string }).error || 'Catalog sync failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Hosting &amp; Cloud Plans</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Catalog SKUs come from the plan registry. Filter by product family, edit sellable fields, and deactivate instead of deleting live plans.
          </p>
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void syncEnterpriseCatalog()} disabled={syncing} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-signal/15 border border-signal/30 text-signal text-[12px] font-semibold disabled:opacity-50">
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Sync catalog
            </button>
            <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted text-[13px]">View on site</Link>
            <button
              onClick={() => setEditing({ id: '', name: '', tier: 'starter', category: 'vps', price_monthly: 0, price_annual: 0, features: [], is_active: true, is_popular: false, sort_order: 10, provisioning_type: 'manual' })}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium"
            >
              <Plus className="h-3.5 w-3.5" />New custom plan
            </button>
          </div>
        )}
      </div>

      {loadError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-300">{loadError}</div>
      ) : null}

      {!editing && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {[
              ['Catalog', stats.count],
              ['Sellable', stats.sellable],
              ['Retired / disabled', stats.retired],
              ['Price drift', stats.drift],
              ['Not in database', stats.unsynced],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-border bg-muted/10 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className="text-sm font-semibold mt-1">{value}</p>
              </div>
            ))}
          </div>
          <div className="grid md:grid-cols-4 gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plan id, name, family" className="rounded-md border border-border bg-background px-3 py-1.5 text-[13px] md:col-span-2" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-md border border-border bg-background px-3 py-1.5 text-[13px]">
              {categories.map((c) => (
                <option key={c} value={c}>{c === 'all' ? 'All families' : PLAN_CATEGORY_LABELS[c] || c}</option>
              ))}
            </select>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value as typeof visibility)} className="rounded-md border border-border bg-background px-3 py-1.5 text-[13px]">
              <option value="all">All plans</option>
              <option value="sellable">Sellable</option>
              <option value="retired">Retired / disabled</option>
            </select>
          </div>
          <AutoToolbar desk={desk} noSearch />
          <p className="text-[12px] text-muted-foreground">{desk.filtered.length} plan(s) in this view · {rows.length} in catalog</p>
        </>
      )}

      {editing ? (
        <div className="rounded-lg border border-border p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{editing.id ? `Edit ${String(editing.id)}` : 'New custom plan'}</h3>
            <button onClick={() => setEditing(null)} className="text-[13px] underline">Back to catalog</button>
          </div>
          {editing.registry ? (
            <p className="text-[12px] text-amber-300">This SKU is in the plan registry. Prices stay locked to registry paise. Edit the registry, then sync the catalog.</p>
          ) : null}
          {editing.missing_from_db ? (
            <p className="text-[12px] text-amber-300">This registry SKU is not in hosting_plans yet. Save or Sync catalog to publish it.</p>
          ) : null}
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Name"><input className="input-base text-[13px] py-1.5" value={String(editing.name || '')} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Plan ID"><input className="input-base text-[13px] py-1.5 font-mono" value={String(editing.id || '')} onChange={(e) => setEditing({ ...editing, id: e.target.value })} disabled={Boolean(editing.registry)} /></Field>
            <Field label="Family">
              <select className="input-base text-[13px] py-1.5" value={String(editing.category || 'vps')} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                {Object.entries(PLAN_CATEGORY_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </Field>
            <Field label="Tier"><input className="input-base text-[13px] py-1.5" value={String(editing.tier || '')} onChange={(e) => setEditing({ ...editing, tier: e.target.value })} /></Field>
            <Field label="Provisioning">
              <select className="input-base text-[13px] py-1.5" value={String(editing.provisioning_type || 'manual')} onChange={(e) => setEditing({ ...editing, provisioning_type: e.target.value })}>
                <option value="manual">Manual</option>
                <option value="proxmox">Proxmox</option>
                <option value="hestiacp">HestiaCP</option>
                <option value="cyberpanel">CyberPanel</option>
                <option value="pterodactyl">Pterodactyl</option>
              </select>
            </Field>
            <Field label="Sort"><input type="number" className="input-base text-[13px] py-1.5" value={Number(editing.sort_order || 0)} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} /></Field>
            <Field label="Monthly ₹"><input type="number" disabled={Boolean(editing.id && editing.registry_monthly != null)} className="input-base text-[13px] py-1.5" value={Number(editing.price_monthly || 0)} onChange={(e) => setEditing({ ...editing, price_monthly: Number(e.target.value) })} /></Field>
            <Field label="Annual ₹"><input type="number" disabled={Boolean(editing.id && editing.registry_monthly != null)} className="input-base text-[13px] py-1.5" value={Number(editing.price_annual || 0)} onChange={(e) => setEditing({ ...editing, price_annual: Number(e.target.value) })} /></Field>
            {editing.id && editing.registry_monthly != null ? (
              <p className="sm:col-span-2 text-[11px] text-muted-foreground">Catalog prices come from the plan registry. Change paise there, then sync.</p>
            ) : null}
            <Field label="CPU"><input className="input-base text-[13px] py-1.5" value={String(editing.cpu || '')} onChange={(e) => setEditing({ ...editing, cpu: e.target.value })} /></Field>
            <Field label="RAM"><input className="input-base text-[13px] py-1.5" value={String(editing.ram || '')} onChange={(e) => setEditing({ ...editing, ram: e.target.value })} /></Field>
            <Field label="Storage"><input className="input-base text-[13px] py-1.5" value={String(editing.storage || '')} onChange={(e) => setEditing({ ...editing, storage: e.target.value })} /></Field>
            <Field label="Bandwidth"><input className="input-base text-[13px] py-1.5" value={String(editing.bandwidth || '')} onChange={(e) => setEditing({ ...editing, bandwidth: e.target.value })} /></Field>
          </div>
          <Field label="Short description"><input className="input-base text-[13px] py-1.5" value={String(editing.short_description || '')} onChange={(e) => setEditing({ ...editing, short_description: e.target.value })} /></Field>
          <Field label="Features (one per line)">
            <textarea className="input-base text-[13px]" rows={5} value={Array.isArray(editing.features) ? (editing.features as string[]).join('\n') : String(editing.features || '')} onChange={(e) => setEditing({ ...editing, features: e.target.value })} />
          </Field>
          <div className="flex gap-6 text-[13px]">
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editing.is_popular)} onChange={(e) => setEditing({ ...editing, is_popular: e.target.checked })} />Popular</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={editing.is_active !== false} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} />Sellable</label>
          </div>
          <button onClick={() => void savePlan()} disabled={saving} className="rounded bg-primary text-primary-foreground px-4 py-1.5 text-[12px] disabled:opacity-50">
            {saving ? 'Saving…' : 'Save plan'}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-10 text-center text-[13px] text-muted-foreground">No plans in this segment.</div>
          ) : groups.map((group) => (
            <section key={group.category} className="rounded-lg border border-border overflow-hidden">
              <div className="px-4 py-2 bg-muted/20 border-b border-border/50 flex justify-between">
                <h2 className="text-sm font-semibold">{group.label}</h2>
                <span className="text-[11px] text-muted-foreground">{group.plans.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Plan</th>
                      <th className="px-3 py-2">Specs</th>
                      <th className="px-3 py-2">Provision</th>
                      <th className="px-3 py-2 text-right">Monthly</th>
                      <th className="px-3 py-2 text-right">Annual</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.plans.map((plan) => (
                      <tr key={String(plan.id)} className="border-t border-border/30">
                        <td className="px-3 py-2">
                          <p className="font-medium">{String(plan.name)}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">{String(plan.id)} · {String(plan.tier || '—')}</p>
                          {plan.short_description ? <p className="text-[11px] text-muted-foreground mt-0.5">{String(plan.short_description)}</p> : null}
                          {plan.price_drift ? <p className="text-[10px] text-amber-400">DB price differs from registry ({formatPlanInr(plan.registry_monthly)})</p> : null}
                          {plan.missing_from_db ? <p className="text-[10px] text-amber-400">Registry SKU missing from database</p> : null}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-muted-foreground">
                          {[plan.cpu, plan.ram, plan.storage, plan.bandwidth].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="px-3 py-2">{String(plan.provisioning_type || 'manual')}</td>
                        <td className="px-3 py-2 text-right">{formatPlanInr(plan.price_monthly)}</td>
                        <td className="px-3 py-2 text-right">{formatPlanInr(plan.price_annual)}</td>
                        <td className="px-3 py-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${plan.is_active ? 'bg-emerald-500/10 text-emerald-500' : 'bg-muted text-muted-foreground'}`}>
                            {plan.retired ? 'Retired' : plan.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex gap-2">
                            <button className="underline text-[11px]" onClick={() => setEditing(plan)}>Edit</button>
                            <button
                              className="underline text-[11px]"
                              onClick={() => {
                                setRevisionPlan(String(plan.id));
                                void adminFetch('list-plan-revisions', { planId: plan.id }).then(async (res) => {
                                  const json = await res.json().catch(() => ({}));
                                  setRevisions(((json as { data?: Array<Record<string, unknown>> }).data) || []);
                                });
                              }}
                            >
                              Revisions
                            </button>
                            <button
                              className="underline text-[11px]"
                              disabled={actionLoading === plan.id}
                              onClick={() => void toggleActive(plan)}
                            >
                              {plan.missing_from_db ? 'Publish' : plan.is_active ? 'Disable' : 'Enable'}
                            </button>
                            {!plan.registry ? (
                              <button className="underline text-[11px] text-red-400" disabled={actionLoading === plan.id} onClick={() => deletePlan(String(plan.id))}>Delete</button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
      {revisionPlan ? (
        <section className="rounded-lg border border-border p-4 space-y-2">
          <div className="flex justify-between">
            <h2 className="text-sm font-semibold">Revisions for {revisionPlan}</h2>
            <button type="button" className="text-xs underline" onClick={() => { setRevisionPlan(''); setRevisions([]); }}>Close</button>
          </div>
          {revisions.length ? revisions.map((row) => (
            <p key={String(row.id)} className="text-xs text-muted-foreground">
              {String(row.created_at || '').slice(0, 19)} · {String(row.actor_email || 'staff')}
            </p>
          )) : <p className="text-xs text-muted-foreground">No revisions recorded yet.</p>}
        </section>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className="text-[13px] font-medium mb-1 block text-muted-foreground">{label}</label>{children}</div>;
}
