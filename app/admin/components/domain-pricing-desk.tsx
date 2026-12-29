'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import { AutoToolbar, DeskPager, useAutoDesk } from './desk-kit';
import { Margin } from './domain-manage';
import { PriceHistory, PricingSummary, RateCells, RatePreview, useRateDesk, type PriceHistoryRow } from './domain-pricing-insights';
import { applyTargetMargin, extensionEconomics, termCost } from '@/lib/domains/economics';
import { DOMAIN_CATEGORIES, type DomainCategory, type DomainTld } from '@/lib/domains/catalog';
import { downloadText } from '@/components/domains/domain-analytics';
import { parseCsv, toCsv } from '@/lib/domains/analytics';
import {
  buildPriceBook, clampTerm, normalizeAccountPolicy, normalizeRateOverride, quoteDomain, quoteFloor, roundRupee,
  type DomainOperationKind,
  type DiscountTier, type DomainAccountPolicy, type DomainPricingPolicy, type DomainRateOverride,
} from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

type Account = DomainAccountPolicy & { email: string };
type History = PriceHistoryRow;
type Data = { policy: DomainPricingPolicy; overrides: DomainRateOverride[]; catalog: DomainTld[]; accounts: Account[]; history: History[]; available: boolean };

const EMPTY_ACCOUNTS: Account[] = [];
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
  const [targetMargin, setTargetMargin] = useState(2500);
  const [picked, setPicked] = useState<string[]>([]);
  const [customPlan, setCustomPlan] = useState('');
  const [customPrice, setCustomPrice] = useState(0);
  const [sim, setSim] = useState({ planId: '', years: 1, owned: 0, discount: 0, kind: 'register' as DomainOperationKind });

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

  const economics = useMemo(() => (data ? data.overrides.map((r) => extensionEconomics(data.catalog.find((t) => t.planId === r.planId)!, r, data.policy)) : []), [data]);
  const rates = useRateDesk(economics);
  const accountDesk = useAutoDesk(data?.accounts || EMPTY_ACCOUNTS, 'domain-policies', { local: true, search: true });

  if (!data) return error ? <p className="text-sm text-red-500">{error}</p> : <Loader2 className="w-5 h-5 animate-spin" />;
  const tldOf = (id: string) => data.catalog.find((t) => t.planId === id)!;
  const setPolicy = (patch: Partial<DomainPricingPolicy>) => setData({ ...data, policy: { ...data.policy, ...patch } });
  const setRate = (patch: Partial<DomainRateOverride>) => setEdit((r) => (r ? { ...r, ...patch } : r));
  const rows = rates.desk.filtered.map((e) => e.row);
  const target = picked.length ? data.overrides.filter((r) => picked.includes(r.planId)) : data.overrides;
  const scope = picked.length ? `${picked.length} selected` : 'all';
  const bulkSave = async (label: string, fn: (r: DomainRateOverride) => DomainRateOverride) => {
    if (!window.confirm(`${label} for ${scope} extensions?`)) return;
    if (await send('save-domain-pricing', { rates: target.map(fn) })) setPicked([]);
  };
  const CSV_HEAD = ['tld', 'enabled', 'mode', 'register', 'renew', 'transfer', 'cost_register', 'cost_renew', 'cost_transfer', 'markup_pct', 'min_years', 'max_years', 'featured', 'privacy', 'note'];
  const exportCsv = () => downloadText('domain-pricing.csv', toCsv([CSV_HEAD, ...data.overrides.map((r) => [
    tldOf(r.planId).tld, r.enabled, r.mode, r.registerPaise / 100, r.renewPaise / 100, r.transferPaise / 100,
    r.costRegisterPaise / 100, r.costRenewPaise / 100, r.costTransferPaise / 100, r.markupBps == null ? '' : r.markupBps / 100,
    r.minYears, r.maxYears, r.featured, r.privacySupported, r.note,
  ])]), 'text/csv');
  const importCsv = async (file: File) => {
    const [head, ...lines] = parseCsv(await file.text());
    const idx = (k: string) => (head || []).findIndex((h) => h.trim().toLowerCase() === k);
    if (idx('tld') < 0) return showToast('error', 'The CSV needs a tld column.');
    const next = lines.flatMap((line) => {
      const get = (k: string) => (idx(k) >= 0 ? (line[idx(k)] || '').trim() : '');
      const tld = get('tld').toLowerCase().replace(/^\.?/, '.');
      const base = data.overrides.find((r) => tldOf(r.planId).tld === tld);
      if (!base) return [];
      const money = (k: string, f: number) => (get(k) !== '' && Number.isFinite(Number(get(k))) ? Math.round(Number(get(k)) * 100) : f);
      const flag = (k: string, f: boolean) => (get(k) === '' ? f : /^(true|1|yes)$/i.test(get(k)));
      return [{
        ...base, enabled: flag('enabled', base.enabled), mode: get('mode') === 'cost_plus' ? 'cost_plus' as const : get('mode') === 'fixed' ? 'fixed' as const : base.mode,
        registerPaise: money('register', base.registerPaise), renewPaise: money('renew', base.renewPaise), transferPaise: money('transfer', base.transferPaise),
        costRegisterPaise: money('cost_register', base.costRegisterPaise), costRenewPaise: money('cost_renew', base.costRenewPaise), costTransferPaise: money('cost_transfer', base.costTransferPaise),
        markupBps: get('markup_pct') === '' ? base.markupBps : Math.round(Number(get('markup_pct')) * 100),
        minYears: Number(get('min_years')) || base.minYears, maxYears: Number(get('max_years')) || base.maxYears,
        featured: flag('featured', base.featured), privacySupported: flag('privacy', base.privacySupported),
        note: idx('note') >= 0 ? get('note').replace(/^'/, '') : base.note,
      }];
    });
    if (!next.length) return showToast('error', 'No known extensions found in that CSV.');
    if (window.confirm(`Import prices for ${next.length} extensions?`)) await send('save-domain-pricing', { rates: next });
  };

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
          <PricingSummary list={economics} />
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" disabled={busy} className={btn} onClick={() => void send('sync-domain-costs', {})}>Sync NameSilo costs</button>
            <button type="button" disabled={busy} className={btn} onClick={() => { if (window.confirm('Switch all synced extensions to cost-plus pricing?')) void send('sync-domain-costs', { applyCostPlus: true }); }}>Sync and apply cost-plus</button>
            <div className="w-28"><Num label="Adjust %" value={adjust} step={1} onChange={setAdjust} /></div>
            <button type="button" disabled={busy || !adjust} className={btn} onClick={() => {
              const f = (v: number) => roundRupee(v * (1 + adjust / 100));
              void bulkSave(`Raise prices ${adjust}%`, (r) => ({ ...r, registerPaise: f(r.registerPaise), renewPaise: f(r.renewPaise), transferPaise: f(r.transferPaise) }));
            }}>Raise {scope}</button>
            <button type="button" disabled={busy || !adjust || adjust >= 90} className={btn} onClick={() => {
              const f = (v: number) => roundRupee(v * (1 - adjust / 100));
              void bulkSave(`Lower prices ${adjust}%`, (r) => ({ ...r, registerPaise: f(r.registerPaise), renewPaise: f(r.renewPaise), transferPaise: f(r.transferPaise) }));
            }}>Lower {scope}</button>
            <div className="w-32"><Num label="Target margin %" value={targetMargin} scale={100} step={0.5} onChange={setTargetMargin} /></div>
            <button type="button" disabled={busy || targetMargin >= 9000} className={btn} onClick={() => void bulkSave(`Set prices for a ${targetMargin / 100}% margin`, (r) => applyTargetMargin(r, targetMargin))}>Apply margin to {scope}</button>
            <button type="button" className={btn} onClick={exportCsv}>Export price sheet</button>
            <label className={`${btn} cursor-pointer`}>Import CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f); }} /></label>
          </div>
          {rates.toolbar}
          <div className="flex flex-wrap items-center gap-2">
            {picked.length ? (
              <>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Put on sale', (r) => ({ ...r, enabled: true }))}>Enable</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Hide', (r) => ({ ...r, enabled: false }))}>Hide</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Feature', (r) => ({ ...r, featured: true }))}>Feature</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Unfeature', (r) => ({ ...r, featured: false }))}>Unfeature</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Use cost-plus', (r) => ({ ...r, mode: 'cost_plus' }))}>Cost-plus</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Use fixed prices', (r) => ({ ...r, mode: 'fixed' }))}>Fixed</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('End promotions', (r) => ({ ...r, promoPaise: null, promoEndsAt: null }))}>End promos</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Pause registrations', (r) => ({ ...r, registerEnabled: false }))}>Pause registrations</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Resume registrations and transfers', (r) => ({ ...r, registerEnabled: true, transferEnabled: true }))}>Resume all</button>
                <button type="button" disabled={busy} className={btn} onClick={() => void bulkSave('Pause transfers', (r) => ({ ...r, transferEnabled: false }))}>Pause transfers</button>
                <button type="button" className={btn} onClick={() => setPicked([])}>Clear selection</button>
              </>
            ) : null}
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="text-[12px] text-muted-foreground border-b border-border">
                <tr><th className="px-3 py-2"><input type="checkbox" aria-label="Select all extensions" checked={picked.length > 0 && rows.every((r) => picked.includes(r.planId))} onChange={(e) => setPicked(e.target.checked ? rows.map((r) => r.planId) : [])} /></th>{['Extension', 'Mode', 'Registration', 'Renewal', 'Transfer', 'Renewal change', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rates.desk.visible.map((e) => {
                  const row = e.row;
                  const live = e.rate;
                  return (
                    <tr key={row.planId} className={`border-b border-border/50 ${edit?.planId === row.planId ? 'bg-primary/5' : ''}`}>
                      <td className="px-3 py-2 align-top"><input type="checkbox" aria-label={`Select ${live.tld}`} checked={picked.includes(row.planId)} onChange={(ev) => setPicked((p) => (ev.target.checked ? [...p, row.planId] : p.filter((x) => x !== row.planId)))} /></td>
                      <td className="px-3 py-2 align-top font-medium">{live.tld}{row.featured ? <span className="ml-1 text-[10px] text-amber-500">★</span> : null}<span className="block text-[11px] font-normal text-muted-foreground">{live.category}</span></td>
                      <td className="px-3 py-2 align-top text-[12px]">{row.mode === 'cost_plus' ? `Cost +${(row.markupBps ?? data.policy.defaultMarkupBps) / 100}%` : 'Fixed'}</td>
                      <RateCells e={e} />
                      <td className={`px-3 py-2 align-top text-[12px] ${row.enabled ? 'text-emerald-500' : 'text-red-500'}`}>{row.enabled ? (!row.registerEnabled ? 'Transfer only' : !row.transferEnabled ? 'Register only' : 'On sale') : 'Hidden'}</td>
                      <td className="px-3 py-2 align-top text-right"><button type="button" className={btn} onClick={() => { setEdit(row); setTimeout(() => document.getElementById('domain-rate-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}>Edit</button></td>
                    </tr>
                  );
                })}
                {!rates.desk.visible.length ? <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">No extensions match.</td></tr> : null}
              </tbody>
            </table>
            <DeskPager desk={rates.desk} />
          </div>
          <p className="text-[11.5px] text-muted-foreground">Each cell shows the selling price, the registrar cost, and the profit with its margin. Prices exclude tax.</p>
          {edit ? (
            <form id="domain-rate-editor" className={box} onSubmit={async (e) => { e.preventDefault(); if (await send('save-domain-pricing', { rates: [edit] })) setEdit(null); }}>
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
                <label className="block text-[12px] text-muted-foreground">Category
                  <select value={edit.category} onChange={(e) => setRate({ category: e.target.value as DomainCategory | '' })} className={`${field} mt-1 text-foreground`}>
                    <option value="">Default ({tldOf(edit.planId).category})</option>
                    {DOMAIN_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block text-[12px] text-muted-foreground">Sort order (lower first)
                  <input type="number" value={edit.sortOrder} onChange={(e) => setRate({ sortOrder: Number(e.target.value) })} className={`${field} mt-1 text-foreground`} />
                </label>
              </div>
              <label className="block text-[12px] text-muted-foreground">Public note
                <input value={edit.note} maxLength={160} onChange={(e) => setRate({ note: e.target.value })} className={`${field} mt-1 text-foreground`} />
              </label>
              <div className="flex flex-wrap gap-4 text-sm">
                {([['enabled', 'On sale'], ['registerEnabled', 'Registrations'], ['transferEnabled', 'Transfers'], ['featured', 'Featured'], ['privacySupported', 'WHOIS privacy supported']] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={edit[key]} onChange={(e) => setRate({ [key]: e.target.checked })} />{label}</label>
                ))}
              </div>
              <RatePreview e={extensionEconomics(tldOf(edit.planId), normalizeRateOverride(tldOf(edit.planId), edit), data.policy)} />
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save</button>
                <button type="button" disabled={busy} className={btn} onClick={async () => { if (window.confirm('Reset this extension to catalog defaults? Synced costs are cleared.') && await send('save-domain-pricing', { resetPlanId: edit.planId })) setEdit(null); }}>Reset to default</button>
              </div>
            </form>
          ) : null}
        </>
      ) : null}

      {tab === 'rules' ? (
        <form className={box} onSubmit={(e) => { e.preventDefault(); void send('save-domain-pricing', { policy: data.policy }); }}>
          <div className="grid gap-3 sm:grid-cols-4">
            <Num label="Default markup %" value={data.policy.defaultMarkupBps} scale={100} step={0.5} onChange={(defaultMarkupBps) => setPolicy({ defaultMarkupBps })} />
            <Num label="Minimum markup over cost %" value={data.policy.minMarginBps} scale={100} step={0.5} onChange={(minMarginBps) => setPolicy({ minMarginBps })} />
            <Num label="Maximum discount %" value={data.policy.maxDiscountBps} scale={100} step={0.5} onChange={(maxDiscountBps) => setPolicy({ maxDiscountBps })} />
            <Num label="Domains per account" value={data.policy.defaultMaxDomains} onChange={(defaultMaxDomains) => setPolicy({ defaultMaxDomains })} />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.policy.requirePaidTransfer} onChange={(e) => setPolicy({ requirePaidTransfer: e.target.checked })} />Require payment before transfer review</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.policy.apiEnabled} onChange={(e) => setPolicy({ apiEnabled: e.target.checked })} />Enable the customer domain API</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={data.policy.salesPaused} onChange={(e) => setPolicy({ salesPaused: e.target.checked })} />Pause all new registrations and transfers (renewals continue)</label>
          {data.policy.salesPaused ? <input aria-label="Pause message" value={data.policy.salesPausedMessage} maxLength={160} onChange={(e) => setPolicy({ salesPausedMessage: e.target.value })} placeholder="Message shown to customers" className={field} /> : null}
          <label className="block text-[12px] text-muted-foreground">Blocked name terms (comma separated)
            <textarea key={data.policy.blockedTerms.join(',')} defaultValue={data.policy.blockedTerms.join(', ')} rows={2} onBlur={(e) => setPolicy({ blockedTerms: e.target.value.split(/[\s,]+/).filter(Boolean) })} className={`${field} mt-1 text-foreground`} />
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <Tiers title="Term discounts" unit="Years" tiers={data.policy.termTiers} onChange={(termTiers) => setPolicy({ termTiers })} />
            <Tiers title="Volume discounts" unit="Owned domains" tiers={data.policy.volumeTiers} onChange={(volumeTiers) => setPolicy({ volumeTiers })} />
          </div>
          <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save rules</button>
        </form>
      ) : null}

      {tab === 'rules' ? (() => {
        const planId = sim.planId || data.catalog[0]?.planId || '';
        const book = buildPriceBook({ overrides: data.overrides, policy: data.policy, ownedDomains: sim.owned, signedIn: true, account: normalizeAccountPolicy('', { discountBps: sim.discount }) });
        const override = data.overrides.find((r) => r.planId === planId);
        const rate = book.rates.find((r) => r.planId === planId);
        const term = rate ? clampTerm(rate, sim.kind, sim.years) : sim.years;
        const quote = quoteDomain(book, planId, sim.kind, term, { floorPaise: override ? quoteFloor(override, data.policy, sim.kind, term) : 0 });
        const cost = quote && override ? termCost(override, sim.kind, quote.years) : 0;
        return (
          <div className={box}>
            <h3 className="text-sm font-semibold">Price simulator</h3>
            <div className="grid gap-3 sm:grid-cols-5">
              <label className="block text-[12px] text-muted-foreground">Order type
                <select value={sim.kind} onChange={(e) => setSim({ ...sim, kind: e.target.value as DomainOperationKind })} className={`${field} mt-1 text-foreground`}>
                  <option value="register">Registration</option><option value="renew">Renewal</option><option value="transfer">Transfer</option>
                </select>
              </label>
              <label className="block text-[12px] text-muted-foreground">Extension
                <select value={planId} onChange={(e) => setSim({ ...sim, planId: e.target.value })} className={`${field} mt-1 text-foreground`}>{data.catalog.map((t) => <option key={t.planId} value={t.planId}>{t.tld}</option>)}</select>
              </label>
              <Num label="Years" value={sim.years} onChange={(years) => setSim({ ...sim, years })} />
              <Num label="Owned domains" value={sim.owned} onChange={(owned) => setSim({ ...sim, owned })} />
              <Num label="Account discount %" value={sim.discount} scale={100} onChange={(discount) => setSim({ ...sim, discount })} />
            </div>
            {quote ? <p className="text-sm">Customer pays <strong>{formatPaise(quote.totalPaise)}</strong> for {quote.years} year(s){quote.discountPaise ? `, saving ${formatPaise(quote.discountPaise)}` : ''}. Renews at {formatPaise(quote.nextRenewalPaise)}/year.</p> : null}
            {quote ? (
              <dl className="grid gap-2 text-[12.5px] sm:grid-cols-4">
                <div><dt className="text-muted-foreground">List price</dt><dd>{formatPaise(quote.listPaise)}</dd></div>
                <div><dt className="text-muted-foreground">Discount</dt><dd>{formatPaise(quote.discountPaise)}{quote.discountReasons.length ? <span className="block text-[11px] text-muted-foreground">{quote.discountReasons.join(', ')}</span> : null}</dd></div>
                <div><dt className="text-muted-foreground">Registrar cost</dt><dd>{cost ? formatPaise(cost) : '—'}</dd></div>
                <div><dt className="text-muted-foreground">Profit</dt><dd>{cost ? <>{formatPaise(quote.totalPaise - cost)} · <Margin bps={Math.round(((quote.totalPaise - cost) / quote.totalPaise) * 10000)} /></> : '—'}</dd></div>
              </dl>
            ) : null}
          </div>
        );
      })() : null}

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
              {([['changesBlocked', 'Block all changes'], ['dnsBlocked', 'Block DNS changes'], ['apiBlocked', 'Block API access']] as const).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={account[k]} onChange={(e) => setAccount({ ...account, [k]: e.target.checked })} />{l}</label>
              ))}
            </div>
            <label className="block w-56 text-[12px] text-muted-foreground">Pricing benefits end
              <input type="date" value={account.expiresAt ? account.expiresAt.slice(0, 10) : ''} onChange={(e) => setAccount({ ...account, expiresAt: e.target.value ? `${e.target.value}T23:59:59.000Z` : null })} className={`${field} mt-1 text-foreground`} />
            </label>
            <div className="space-y-2">
              <p className="text-[12px] font-medium">Agreed yearly prices</p>
              <div className="flex flex-wrap items-end gap-2">
                <select aria-label="Extension" value={customPlan} onChange={(e) => setCustomPlan(e.target.value)} className={`${field} !w-32`}>
                  <option value="">Extension</option>{data.catalog.map((t) => <option key={t.planId} value={t.planId}>{t.tld}</option>)}
                </select>
                <div className="w-32"><Num label="Price ₹" value={customPrice} scale={100} onChange={setCustomPrice} /></div>
                <button type="button" disabled={!customPlan || !customPrice} className={btn} onClick={() => { setAccount({ ...account, customRates: { ...account.customRates, [customPlan]: customPrice } }); setCustomPlan(''); setCustomPrice(0); }}>Add</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(account.customRates).map(([id, v]) => (
                  <button key={id} type="button" className={btn} title="Remove" onClick={() => { const next = { ...account.customRates }; delete next[id]; setAccount({ ...account, customRates: next }); }}>{tldOf(id)?.tld || id} {formatPaise(v)}{(() => { const c = data.overrides.find((r) => r.planId === id)?.costRenewPaise || 0; return c ? <> · <Margin bps={Math.round(((v - c) / v) * 10000)} /></> : null; })()} ×</button>
                ))}
              </div>
            </div>
            <button type="submit" disabled={busy} className={`${btn} font-semibold`}>Save policy</button>
          </form>
          <div className={box}>
            {data.accounts.length ? <AutoToolbar desk={accountDesk} placeholder="Search customer policies" /> : null}
            {data.accounts.length === 0 ? <p className="text-sm text-muted-foreground">No customer policies yet.</p> : accountDesk.visible.map((row) => (
              <div key={row.userId} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2 text-sm">
                <span>{row.email} · {row.label || 'Custom'} · {row.discountBps / 100}% off · limit {row.maxDomains ?? 'default'}{row.purchaseBlocked ? ' · purchases blocked' : ''}{row.transferOutBlocked ? ' · transfer out blocked' : ''}{row.changesBlocked ? ' · changes blocked' : ''}{row.dnsBlocked ? ' · DNS blocked' : ''}{row.apiBlocked ? ' · API blocked' : ''}{Object.keys(row.customRates || {}).length ? ` · ${Object.keys(row.customRates).length} agreed prices` : ''}{row.expiresAt ? ` · until ${new Date(row.expiresAt).toLocaleDateString('en-IN')}` : ''}</span>
                <span className="flex gap-2">
                  <button type="button" className={btn} onClick={() => { setEmail(row.email); setAccount(row); }}>Edit</button>
                  <button type="button" disabled={busy} className={btn} onClick={() => { if (window.confirm(`Remove the domain policy for ${row.email}?`)) void send('save-domain-account-policy', { removeUserId: row.userId }); }}>Remove</button>
                </span>
              </div>
            ))}
            <DeskPager desk={accountDesk} />
          </div>
        </>
      ) : null}

      {tab === 'history' ? <PriceHistory rows={data.history} /> : null}
    </div>
  );
}
