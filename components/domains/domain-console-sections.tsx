'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, KeyRound, Trash2 } from 'lucide-react';
import { domainAction, type DomainActionResult } from '@/components/domains/domain-account';
import { downloadText } from '@/components/domains/domain-analytics';
import { fieldCls, portalTransport, primaryCls, secondaryCls } from '@/components/domains/domain-advanced';
import type { DomainTemplateView } from '@/components/domains/domain-controls';
import { parseZoneFile, toCsv, toZoneFile } from '@/lib/domains/analytics';
import { DOMAIN_API_BASE, DOMAIN_API_ENDPOINTS } from '@/lib/domains/apiCatalog';
import { ownershipCost, quoteDomain, termRange, type DomainOperationKind, type DomainPriceBook } from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';
import { publishedBrowserOrigin } from '@/lib/platform/publicSite';

const card = 'rounded-2xl border border-hairline p-5 min-w-0';

function Notice({ value }: { value: DomainActionResult | null }) {
  return value ? <p role="status" className={`text-xs ${value.ok ? 'text-emerald-500' : 'text-red-500'}`}>{value.message}</p> : null;
}

export function PortalDomainPricing({ book }: { book: DomainPriceBook }) {
  const rates = useMemo(() => book.rates.filter((r) => r.enabled), [book]);
  const [q, setQ] = useState('');
  const [planId, setPlanId] = useState(rates[0]?.planId || '');
  const [kind, setKind] = useState<DomainOperationKind>('register');
  const [years, setYears] = useState(1);
  const rate = rates.find((r) => r.planId === planId) || rates[0];
  const range = rate ? termRange(rate, kind) : { min: 1, max: 1 };
  const quote = rate ? quoteDomain(book, rate.planId, kind, years) : null;
  const visible = rates.filter((r) => !q || `${r.tld} ${r.category}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Your domain prices</h2>
            <p className="text-xs text-text-muted-v4">
              {book.account.discountBps ? `${book.account.label || 'Account'} pricing: ${book.account.discountBps / 100}% off at checkout. ` : ''}Per year, before tax.
            </p>
          </div>
          <button type="button" className={secondaryCls} onClick={() => downloadText('domain-prices.csv', toCsv([['Extension', 'Category', 'Register INR', 'Renew INR', 'Transfer INR'], ...visible.map((r) => [r.tld, r.category, r.registerPaise / 100, r.renewPaise / 100, r.transferPaise / 100])]), 'text/csv')}>Export</button>
        </div>
        {book.salesPaused ? <p className="text-sm text-amber-500">{book.salesPaused}</p> : null}
        <input aria-label="Search extensions" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search extensions" className={fieldCls} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-text-muted-v4"><tr>{['Extension', 'Register', 'Renew', 'Transfer', '3 years'].map((h) => <th key={h} className="px-2 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">
              {visible.map((r) => (
                <tr key={r.planId} onClick={() => setPlanId(r.planId)} className={`cursor-pointer hover:bg-ink-surface ${r.planId === rate?.planId ? 'bg-signal/5' : ''}`}>
                  <td className="px-2 py-2"><button type="button" className="font-medium">{r.tld}</button><span className="ml-2 text-xs text-text-muted-v4">{r.category}</span></td>
                  <td className="px-2 py-2">{r.registerEnabled === false ? 'Paused' : formatPaise(r.registerPaise)}{r.promoEndsAt ? <span className="ml-1 text-[10px] text-emerald-500">Promo</span> : null}</td>
                  <td className="px-2 py-2">{formatPaise(r.renewPaise)}</td>
                  <td className="px-2 py-2">{r.transferEnabled === false ? 'Paused' : formatPaise(r.transferPaise)}</td>
                  <td className="px-2 py-2 text-text-muted-v4">{formatPaise(ownershipCost(r, 3))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {rate && quote ? (
        <aside className={`${card} h-fit space-y-3`}>
          <h2 className="text-sm font-semibold">Quote for {rate.tld}</h2>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="Operation" value={kind} onChange={(e) => setKind(e.target.value as DomainOperationKind)} className={fieldCls}>
              <option value="register">Register</option><option value="renew">Renew</option><option value="transfer">Transfer</option>
            </select>
            <select aria-label="Years" value={quote.years} onChange={(e) => setYears(Number(e.target.value))} className={fieldCls}>
              {Array.from({ length: Math.max(1, range.max - range.min + 1) }, (_, i) => range.min + i).map((y) => <option key={y} value={y}>{y} {y === 1 ? 'year' : 'years'}</option>)}
            </select>
          </div>
          <dl className="space-y-1.5 text-sm">
            {quote.lines.map((l) => <div key={l.label} className="flex justify-between gap-2"><dt className="text-text-muted-v4">{l.label}</dt><dd>{formatPaise(l.paise)}</dd></div>)}
            {quote.discountPaise ? <div className="flex justify-between text-emerald-500"><dt>Discount</dt><dd>−{formatPaise(quote.discountPaise)}</dd></div> : null}
            <div className="flex justify-between border-t border-hairline pt-2 font-semibold"><dt>Total</dt><dd>{formatPaise(quote.totalPaise)}</dd></div>
          </dl>
          {quote.discountReasons.map((r) => <p key={r} className="text-xs text-text-muted-v4">{r}</p>)}
          <p className="text-xs text-text-muted-v4">Renews at about {formatPaise(quote.nextRenewalPaise)} per year.</p>
          {rate.note ? <p className="text-xs text-text-secondary-v4">{rate.note}</p> : null}
          {kind === 'register' ? <Link href={`/vaulthost/domains/${rate.slug}/`} className={`${primaryCls} block text-center`}>Search {rate.tld} domains</Link> : null}
          {kind === 'transfer' ? <Link href="/vaulthost/domains/transfer/" className={`${secondaryCls} block text-center`}>Start a transfer</Link> : null}
          {book.termTiers.length || book.volumeTiers.length ? (
            <div className="border-t border-hairline pt-3 text-xs text-text-muted-v4 space-y-1">
              {book.termTiers.map((t) => <p key={`t${t.min}`}>{t.min}+ years: {t.bps / 100}% off</p>)}
              {book.volumeTiers.map((t) => <p key={`v${t.min}`}>{t.min}+ domains: {t.bps / 100}% off</p>)}
            </div>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}

export function DomainTemplates({ templates, domains, onChanged }: { templates: DomainTemplateView[]; domains: Array<{ id: string; domain: string }>; onChanged: () => void }) {
  const [kind, setKind] = useState<'dns' | 'nameservers'>('dns');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [target, setTarget] = useState(domains[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  const act = async (action: string, payload: Record<string, unknown>) => {
    setBusy(true);
    const res = await domainAction(action, payload);
    setBusy(false);
    setNotice(res);
    if (res.ok) onChanged();
    return res.ok;
  };
  const save = async () => {
    const template = kind === 'dns'
      ? { kind, name, records: parseZoneFile('template.invalid', text).records }
      : { kind, name, nameservers: text.split(/[\s,]+/).filter(Boolean) };
    if (await act('template-save', { template })) { setName(''); setText(''); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form className={`${card} space-y-3`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h2 className="text-sm font-semibold">New template</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <select aria-label="Template type" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={fieldCls}>
            <option value="dns">DNS records</option><option value="nameservers">Nameservers</option>
          </select>
          <input aria-label="Template name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Template name" className={fieldCls} />
        </div>
        <textarea aria-label="Template contents" required rows={7} value={text} onChange={(e) => setText(e.target.value)} className={`${fieldCls} font-mono text-xs`}
          placeholder={kind === 'dns' ? '@ 3600 IN A 203.0.113.10\nwww 3600 IN CNAME {domain}' : 'ns1.example.net\nns2.example.net'} />
        <p className="text-xs text-text-muted-v4">{kind === 'dns' ? 'One record per line. {domain} is replaced with the domain you apply it to.' : 'One nameserver per line, at least two.'}</p>
        <button type="submit" disabled={busy} className={primaryCls}>Save template</button>
        <Notice value={notice} />
      </form>
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Saved templates</h2>
          {domains.length ? (
            <select aria-label="Apply to domain" value={target} onChange={(e) => setTarget(e.target.value)} className={`${fieldCls} !w-auto max-w-full`}>
              {domains.map((d) => <option key={d.id} value={d.id}>{d.domain}</option>)}
            </select>
          ) : null}
        </div>
        {templates.length === 0 ? <p className="text-sm text-text-muted-v4">No templates yet. You can also save one from a domain&apos;s DNS records.</p> : templates.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline p-3">
            <div className="min-w-0"><p className="text-sm font-medium">{t.name}</p><p className="text-xs text-text-muted-v4">{t.kind === 'dns' ? `${t.records.length} DNS records` : t.nameservers.join(', ')}</p></div>
            <div className="flex items-center gap-2">
              <button type="button" className="text-xs text-signal" onClick={() => { setKind(t.kind); setName(t.name); setText(t.kind === 'dns' ? toZoneFile('template.invalid', t.records).split('\n').slice(1).join('\n').trim() : t.nameservers.join('\n')); }}>Edit</button>
              {target ? <button type="button" disabled={busy} className="v4-btn-secondary px-2.5 py-1 text-xs" onClick={() => { if (window.confirm(`Apply ${t.name} to ${domains.find((d) => d.id === target)?.domain}?`)) void act('template-apply', { serviceId: target, templateId: t.id }); }}>Apply</button> : null}
              <button type="button" aria-label={`Delete ${t.name}`} disabled={busy} onClick={() => { if (window.confirm(`Delete ${t.name}?`)) void act('template-delete', { templateId: t.id }); }} className="hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

export type DomainApiKeyView = { id: string; name: string; prefix: string; scopes: string[]; createdAt: string | null; lastUsedAt: string | null; expiresAt: string | null; calls: number };
export type DomainApiUsageView = { calls: number; errors: number; avgMs: number; daily: Array<{ day: string; calls: number }>; top: Array<{ method: string; endpoint: string; calls: number }> };

export function ApiUsageSummary({ usage }: { usage: DomainApiUsageView }) {
  const peak = Math.max(1, ...usage.daily.map((d) => d.calls));
  return (
    <section className={`${card} space-y-3`}>
      <h3 className="text-sm font-semibold">API usage, last 30 days</h3>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <div><p className="text-xs text-text-muted-v4">Requests</p><p className="font-semibold">{usage.calls}</p></div>
        <div><p className="text-xs text-text-muted-v4">Errors</p><p className="font-semibold">{usage.errors}</p></div>
        <div><p className="text-xs text-text-muted-v4">Avg response</p><p className="font-semibold">{usage.avgMs} ms</p></div>
      </div>
      {usage.daily.length ? (
        <div className="flex h-16 items-end gap-0.5" role="img" aria-label="API requests per day">
          {usage.daily.map((d) => <div key={d.day} title={`${d.day}: ${d.calls}`} className="flex-1 rounded-t bg-signal/70" style={{ height: `${Math.max(4, (d.calls / peak) * 100)}%` }} />)}
        </div>
      ) : <p className="text-xs text-text-muted-v4">No API requests yet.</p>}
      {usage.top.map((t) => <p key={`${t.method}${t.endpoint}`} className="flex justify-between gap-2 font-mono text-[11px] text-text-secondary-v4"><span className="truncate">{t.method} {t.endpoint}</span><span>{t.calls}</span></p>)}
    </section>
  );
}

export function DomainApiSection({ keys, usage, blocked, sampleDomain, onChanged }: { keys: DomainApiKeyView[]; usage: DomainApiUsageView | null; blocked: boolean; sampleDomain: string; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [level, setLevel] = useState('read');
  const [days, setDays] = useState(90);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  const [origin, setOrigin] = useState('');
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState('');
  useEffect(() => setOrigin(publishedBrowserOrigin(window.location.origin)), []);
  const ep = DOMAIN_API_ENDPOINTS[index];
  const path = ep.path.replace('{domain}', sampleDomain || 'example.com');
  const curl = [
    `curl -X ${ep.method} "${origin}${DOMAIN_API_BASE}${path ? `/${path}` : ''}/"`,
    `  -H "Authorization: Bearer ${secret || '$VAULTHOST_API_KEY'}"`,
    ...(ep.body ? ['  -H "Content-Type: application/json"', `  -d '${JSON.stringify(ep.body)}'`] : []),
  ].join(' \\\n');
  const copy = (text: string) => void navigator.clipboard?.writeText(text);
  const create = async () => {
    setBusy(true);
    try {
      const body = await portalTransport('api-key-create', { name, level, days });
      setSecret(body.secret);
      setName('');
      setNotice({ ok: true, message: body.message });
      onChanged();
    } catch (e) {
      setNotice({ ok: false, message: e instanceof Error ? e.message : 'Could not create the key.' });
    }
    setBusy(false);
  };
  const when = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-IN') : 'Never');

  return (
    <div className="space-y-4">
      {blocked ? <p className="rounded-xl border border-hairline p-3 text-sm text-amber-500">Domain API access is currently disabled for this account.</p> : null}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className={`${card} space-y-3`}>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4 text-signal" /> Domain API keys</h2>
          <form className="grid gap-2 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <input aria-label="Key name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name" className={`${fieldCls} sm:col-span-2`} />
            <select aria-label="Access level" value={level} onChange={(e) => setLevel(e.target.value)} className={fieldCls}>
              <option value="read">Read only</option><option value="write">Manage</option><option value="transfer">Manage + transfer</option>
            </select>
            <select aria-label="Expiry" value={days} onChange={(e) => setDays(Number(e.target.value))} className={fieldCls}>
              <option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option><option value={0}>No expiry</option>
            </select>
            <div className="sm:col-span-4 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy || blocked} className={primaryCls}>Create key</button>
              <span className="text-xs text-text-muted-v4">Unlocking domains and transfers need the transfer level.</span>
            </div>
          </form>
          <Notice value={notice} />
          {secret ? (
            <div className="flex items-center gap-2 rounded-xl border border-signal/40 bg-signal/5 p-3">
              <code className="min-w-0 flex-1 break-all text-xs">{secret}</code>
              <button type="button" aria-label="Copy API key" onClick={() => copy(secret)}><Copy className="h-4 w-4" /></button>
            </div>
          ) : null}
          <ul className="divide-y divide-hairline">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{k.name} <span className="font-mono text-xs text-text-muted-v4">{k.prefix}…</span></p>
                  <p className="text-xs text-text-muted-v4">{k.scopes.map((s) => s.replace('domains:', '')).join(', ')} · {k.calls} calls · last used {when(k.lastUsedAt)} · expires {when(k.expiresAt)}</p>
                </div>
                <button type="button" className="text-xs text-red-500" onClick={async () => { if (window.confirm(`Revoke ${k.name}?`)) { setNotice(await domainAction('api-key-revoke', { keyId: k.id })); onChanged(); } }}>Revoke</button>
              </li>
            ))}
          </ul>
        </section>
        {usage ? <ApiUsageSummary usage={usage} /> : null}
      </div>
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">API reference</h2>
          <a href="/api/openapi/" target="_blank" rel="noreferrer" className="text-xs text-signal">OpenAPI document</a>
        </div>
        <p className="text-xs text-text-muted-v4">Send an Idempotency-Key header on changes to retry safely. Prices are in paise. Purchases and renewals return a checkout link.</p>
        <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-2 min-w-0">
            <input aria-label="Filter endpoints" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter endpoints" className={fieldCls} />
            <ul className="max-h-80 overflow-auto rounded-xl border border-hairline">
              {DOMAIN_API_ENDPOINTS.map((e, i) => ({ e, i })).filter(({ e }) => !filter || `${e.method} ${e.path} ${e.summary}`.toLowerCase().includes(filter.toLowerCase())).map(({ e, i }) => (
                <li key={i}>
                  <button type="button" onClick={() => setIndex(i)} className={`flex w-full gap-2 px-3 py-1.5 text-left font-mono text-[11px] ${i === index ? 'bg-signal/10' : 'hover:bg-ink-surface'}`}>
                    <span className="w-12 shrink-0 text-signal">{e.method}</span><span className="truncate">/{e.path}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-sm">{ep.summary}</p>
            <p className="text-xs text-text-muted-v4">Scope: domains:{ep.scope}</p>
            <pre className="overflow-x-auto rounded-xl bg-ink-surface p-3 text-[11px]">{curl}</pre>
            <button type="button" className={secondaryCls} onClick={() => copy(curl)}>Copy command</button>
          </div>
        </div>
      </section>
    </div>
  );
}
