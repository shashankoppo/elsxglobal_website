'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import type { DomainTld } from '@/lib/domains/catalog';
import {
  normalizeAccountPolicy, resolveRate, roundRupee,
  type DiscountTier, type DomainAccountPolicy, type DomainPricingPolicy, type DomainRateOverride,
} from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

type Account = DomainAccountPolicy & { email: string };
type History = { id: string; scope: string; summary: string; created_at: string };
type Data = { policy: DomainPricingPolicy; overrides: DomainRateOverride[]; catalog: DomainTld[]; accounts: Account[]; history: History[]; available: boolean };

const box = 'rounded-xl border border-border p-4 space-y-3';
const field = 'w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm';
const btn = 'px-3 py-1.5 rounded-md bg-muted text-[12px] disabled:opacity-50';

function Num({ label, value, onChange, scale = 1, step = 1 }: { label: string; value: number; onChange: (v: number) => void; scale?: number; step?: number }) {
  return (
    <label className="block text-[12px] text-muted-foreground">{label}
      <input type="number" min={0} step={step} value={value / scale} onChange={(e) => onChange(Math.round(Number(e.target.value) * scale))} className={`${field} mt-1 text-foreground`} />
    </label>
  );
}

function Tiers({ title, unit, tiers, onChange }: { title: string; unit: string; tiers: DiscountTier[]; onChange: (t: DiscountTier[]) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-[12px] font-medium">{title}</p>
      {tiers.map((tier, i) => (
        <div key={i} className="flex items-end gap-2">
          <Num label={`${unit} or more`} value={tier.min} onChange={(min) => onChange(tiers.map((t, j) => (j === i ? { ...t, min } : t)))} />
          <Num label="Discount %" value={tier.bps} scale={100} step={0.5} onChange={(bps) => onChange(tiers.map((t, j) => (j === i ? { ...t, bps } : t)))} />
          <button type="button" className={btn} onClick={() => onChange(tiers.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className={btn} onClick={() => onChange([...tiers, { min: 2, bps: 500 }])}>Add tier</button>
    </div>
  );
}

export function DomainPricingDesk({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'rates' | 'rules' | 'accounts' | 'history'>('rates');
  const [edit, setEdit] = useState<DomainRateOverride | null>(null);
  const [adjust, setAdjust] = useState(0);
  const [email, setEmail] = useState('');
  const [account, setAccount] = useState<DomainAccountPolicy>(normalizeAccountPolicy('', null));

  const load = useCallback(async () => {
    const res = await adminFetch('get-domain-pricing', {});
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error || 'Domain pricing could not be loaded.');
    setError(body.available ? '' : 'Pricing tables are unavailable. Catalog defaults are shown.');
    setData(body as Data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    const res = await adminFetch(action, payload);
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    showToast(res.ok ? 'success' : 'error', body.message || body.error || 'Request failed');
    if (res.ok) await load();
    return res.ok;
  };

  if (!data) return error ? <p className="text-sm text-red-500">{error}</p> : <Loader2 className="w-5 h-5 animate-spin" />;
  const tldOf = (id: string) => data.catalog.find((t) => t.planId === id)!;
  const setPolicy = (patch: Partial<DomainPricingPolicy>) => setData({ ...data, policy: { ...data.policy, ...patch } });
  const setRate = (patch: Partial<DomainRateOverride>) => setEdit((r) => (r ? { ...r, ...patch } : r));
  const margin = (price: number, cost: number) => (cost > 0 ? `${Math.round(((price - cost) / price) * 100)}%` : '—');

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {([['rates', 'Extension prices'], ['rules', 'Pricing rules'], ['accounts', 'Customer policies'], ['history', 'History']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`${btn} ${tab === id ? 'ring-1 ring-foreground/40 font-semibold' : ''}`}>{label}</button>
        ))}
      </div>

      {tab === 'rates' ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" disabled={busy} className={btn} onClick={() => void send('sync-domain-costs', {})}>Sync NameSilo costs</button>
            <button type="button" disabled={busy} className={btn} onClick={() => { if (window.confirm('Switch all synced extensions to cost-plus pricing?')) void send('sync-domain-costs', { applyCostPlus: true }); }}>Sync and apply cost-plus</button>
            <div className="w-28"><Num label="Adjust all %" value={adjust} step={1} onChange={setAdjust} /></div>
            <button type="button" disabled={busy || !adjust} className={btn} onClick={() => {
              const f = (v: number) => roundRupee(v * (1 + adjust / 100));
              if (!window.confirm(`Raise every fixed price by ${adjust}%?`)) return;
              void send('save-domain-pricing', { rates: data.overrides.map((r) => ({ ...r, registerPaise: f(r.registerPaise), renewPaise: f(r.renewPaise), transferPaise: f(r.transferPaise) })) });
            }}>Raise all</button>
            <button type="button" disabled={busy || !adjust || adjust >= 90} className={btn} onClick={() => {
              const f = (v: number) => roundRupee(v * (1 - adjust / 100));
              if (!window.confirm(`Lower every fixed price by ${adjust}%?`)) return;
              void send('save-domain-pricing', { rates: data.overrides.map((r) => ({ ...r, registerPaise: f(r.registerPaise), renewPaise: f(r.renewPaise), transferPaise: f(r.transferPaise) })) });
            }}>Lower all</button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="text-[12px] text-muted-foreground border-b border-border">
                <tr>{['Extension', 'Mode', 'Register', 'Renew', 'Transfer', 'Cost', 'Margin', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.overrides.map((row) => {
                  const live = resolveRate(tldOf(row.planId), row, data.policy);
                  return (
                    <tr key={row.planId} className="border-b border-border/50">
                      <td className="px-3 py-2 font-medium">{live.tld}</td>
                      <td className="px-3 py-2 text-[12px]">{row.mode === 'cost_plus' ? 'Cost-plus' : 'Fixed'}</td>
                      <td className="px-3 py-2">{formatPaise(live.registerPaise)}{live.promoEndsAt ? ' *' : ''}</td>
                      <td className="px-3 py-2">{formatPaise(live.renewPaise)}</td>
                      <td className="px-3 py-2">{formatPaise(live.transferPaise)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.costRegisterPaise ? formatPaise(row.costRegisterPaise) : '—'}</td>
                      <td className="px-3 py-2">{margin(live.registerPaise, row.costRegisterPaise)}</td>
                      <td className={`px-3 py-2 text-[12px] ${row.enabled ? 'text-emerald-500' : 'text-red-500'}`}>{row.enabled ? 'On sale' : 'Hidden'}</td>
                      <td className="px-3 py-2 text-right"><button type="button" className={btn} onClick={() => setEdit(row)}>Edit</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {edit ? (
            <form className={box} onSubmit={async (e) => { e.preventDefault(); if (await send('save-domain-pricing', { rates: [edit] })) setEdit(null); }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Edit {tldOf(edit.planId).tld}</h3>
                <button type="button" className={btn} onClick={() => setEdit(null)}>Close</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-[12px] text-muted-foreground">Mode
                  <select value={edit.mode} onChange={(e) => setRate({ mode: e.target.value as DomainRateOverride['mode'] })} className={`${field} mt-1 text-foreground`}>
                    <option value="fixed">Fixed price</option><option value="cost_plus">Cost-plus</option>
                  </select>
                </label>
                <Num label="Register ₹" value={edit.registerPaise} scale={100} onChange={(registerPaise) => setRate({ registerPaise })} />
                <Num label="Renew ₹" value={edit.renewPaise} scale={100} onChange={(renewPaise) => setRate({ renewPaise })} />
                <Num label="Transfer ₹" value={edit.transferPaise} scale={100} onChange={(transferPaise) => setRate({ transferPaise })} />
                <Num label="Markup % (0 = default)" value={edit.markupBps || 0} scale={100} step={0.5} onChange={(v) => setRate({ markupBps: v || null })} />
                <Num label="Cost register ₹" value={edit.costRegisterPaise} scale={100} onChange={(costRegisterPaise) => setRate({ costRegisterPaise })} />
                <Num label="Cost renew ₹" value={edit.costRenewPaise} scale={100} onChange={(costRenewPaise) => setRate({ costRenewPaise })} />
                <Num label="Cost transfer ₹" value={edit.costTransferPaise} scale={100} onChange={(costTransferPaise) => setRate({ costTransferPaise })} />
                <Num label="Promo register ₹" value={edit.promoPaise || 0} scale={100} onChange={(v) => setRate({ promoPaise: v || null })} />
                <label className="block text-[12px] text-muted-foreground">Promo ends
                  <input type="date" value={edit.promoEndsAt ? edit.promoEndsAt.slice(0, 10) : ''} onChange={(e) => setRate({ promoEndsAt: e.target.value ? `${e.target.value}T23:59:59.000Z` : null })} className={`${field} mt-1 text-foreground`} />
                </label>
                <Num label="Min years" value={edit.minYears} onChange={(minYears) => setRate({ minYears })} />
                <Num label="Max years" value={edit.maxYears} onChange={(maxYears) => setRate({ maxYears })} />
              </div>
              <label className="block text-[12px] text-muted-foreground">Public note
                <input value={edit.note} maxLength={160} onChange={(e) => setRate({ note: e.target.value })} className={`${field} mt-1 text-foreground`} />
              </label>
              <div className="flex flex-wrap gap-4 text-sm">
                {([['enabled', 'On sale'], ['featured', 'Featured'], ['privacySupported', 'WHOIS privacy supported']] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={edit[key]} onChange={(e) => setRate({ [key]: e.target.checked })} />{label}</label>
                ))}
              </div>
              {(() => {
                const live = resolveRate(tldOf(edit.planId), edit, data.policy);
                return <p className="text-[12px] text-muted-foreground">Customers will see {formatPaise(live.registerPaise)} register · {formatPaise(live.renewPaise)} renew · {formatPaise(live.transferPaise)} transfer</p>;
              })()}
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save</button>
                <button type="button" disabled={busy} className={btn} onClick={async () => { if (await send('save-domain-pricing', { resetPlanId: edit.planId })) setEdit(null); }}>Reset to default</button>
              </div>
            </form>
          ) : null}
        </>
      ) : null}

      {tab === 'rules' ? (
        <form className={box} onSubmit={(e) => { e.preventDefault(); void send('save-domain-pricing', { policy: data.policy }); }}>
          <div className="grid gap-3 sm:grid-cols-4">
            <Num label="Default markup %" value={data.policy.defaultMarkupBps} scale={100} step={0.5} onChange={(defaultMarkupBps) => setPolicy({ defaultMarkupBps })} />
            <Num label="Minimum margin %" value={data.policy.minMarginBps} scale={100} step={0.5} onChange={(minMarginBps) => setPolicy({ minMarginBps })} />
            <Num label="Maximum discount %" value={data.policy.maxDiscountBps} scale={100} step={0.5} onChange={(maxDiscountBps) => setPolicy({ maxDiscountBps })} />
            <Num label="Domains per account" value={data.policy.defaultMaxDomains} onChange={(defaultMaxDomains) => setPolicy({ defaultMaxDomains })} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.policy.requirePaidTransfer} onChange={(e) => setPolicy({ requirePaidTransfer: e.target.checked })} />Require payment before transfer review</label>
          <div className="grid gap-4 md:grid-cols-2">
            <Tiers title="Term discounts" unit="Years" tiers={data.policy.termTiers} onChange={(termTiers) => setPolicy({ termTiers })} />
            <Tiers title="Volume discounts" unit="Owned domains" tiers={data.policy.volumeTiers} onChange={(volumeTiers) => setPolicy({ volumeTiers })} />
          </div>
          <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save rules</button>
        </form>
      ) : null}

      {tab === 'accounts' ? (
        <>
          <form className={box} onSubmit={async (e) => {
            e.preventDefault();
            if (await send('save-domain-account-policy', { email, policy: account })) { setEmail(''); setAccount(normalizeAccountPolicy('', null)); }
          }}>
            <h3 className="text-sm font-semibold">Customer domain policy</h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block text-[12px] text-muted-foreground">Customer email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} mt-1 text-foreground`} /></label>
              <label className="block text-[12px] text-muted-foreground">Tier label<input value={account.label} placeholder="Agency" onChange={(e) => setAccount({ ...account, label: e.target.value })} className={`${field} mt-1 text-foreground`} /></label>
              <Num label="Discount %" value={account.discountBps} scale={100} step={0.5} onChange={(discountBps) => setAccount({ ...account, discountBps })} />
              <label className="block text-[12px] text-muted-foreground">Domain limit<input type="number" min={0} placeholder="Default" value={account.maxDomains ?? ''} onChange={(e) => setAccount({ ...account, maxDomains: e.target.value === '' ? null : Number(e.target.value) })} className={`${field} mt-1 text-foreground`} /></label>
            </div>
            <label className="block text-[12px] text-muted-foreground">Internal note<input value={account.note} onChange={(e) => setAccount({ ...account, note: e.target.value })} className={`${field} mt-1 text-foreground`} /></label>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={account.purchaseBlocked} onChange={(e) => setAccount({ ...account, purchaseBlocked: e.target.checked })} />Block purchases</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={account.transferOutBlocked} onChange={(e) => setAccount({ ...account, transferOutBlocked: e.target.checked })} />Block transfers out</label>
            </div>
            <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save policy</button>
          </form>
          <div className={box}>
            {data.accounts.length === 0 ? <p className="text-sm text-muted-foreground">No customer policies yet.</p> : data.accounts.map((row) => (
              <div key={row.userId} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2 text-sm">
                <span>{row.email} · {row.label || 'Custom'} · {row.discountBps / 100}% off · limit {row.maxDomains ?? 'default'}{row.purchaseBlocked ? ' · purchases blocked' : ''}{row.transferOutBlocked ? ' · transfer out blocked' : ''}</span>
                <span className="flex gap-2">
                  <button type="button" className={btn} onClick={() => { setEmail(row.email); setAccount(row); }}>Edit</button>
                  <button type="button" disabled={busy} className={btn} onClick={() => void send('save-domain-account-policy', { removeUserId: row.userId })}>Remove</button>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {tab === 'history' ? (
        <div className={box}>
          {data.history.length === 0 ? <p className="text-sm text-muted-foreground">No pricing changes yet.</p> : data.history.map((row) => (
            <p key={row.id} className="text-sm"><span className="text-[12px] text-muted-foreground">{new Date(row.created_at).toLocaleString('en-IN')}</span> · {row.summary}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
