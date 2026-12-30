'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { useRegistrarLive } from '@/components/domains/use-domain-pricing';
import { domainCheckoutHref, tldForDomain } from '@/lib/domains/catalog';
import type { DomainPreferences, PortfolioAction, PortfolioReport } from '@/lib/domains/portfolio';
import type { DomainPriceBook } from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

export type DomainAccount = DomainPriceBook['account'] & { transferOutBlocked: boolean; changesBlocked?: boolean; dnsBlocked?: boolean; apiBlocked?: boolean };
export type WatchRow = { id: string; domain: string; last_status: string; checked_at: string | null };
export type DomainActionResult = { ok: boolean; message: string; results?: Array<{ serviceId: string; ok: boolean; message: string }> };

export async function domainAction(action: string, payload: Record<string, unknown> = {}): Promise<DomainActionResult> {
  try {
    const res = await fetch('/api/portal/domains/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, message: String(body.message || body.error || (res.ok ? 'Done.' : 'That action failed.')), results: body.results };
  } catch {
    return { ok: false, message: 'Network error. Try again.' };
  }
}

const card = 'rounded-2xl border border-hairline p-5';
const input = 'w-full rounded-btn border border-hairline bg-ink px-3 py-2 text-sm text-text-primary-v4';

const ACTION_LABEL: Record<PortfolioAction['kind'], string> = {
  renew: 'Renew',
  lock: 'Lock',
  'privacy-on': 'Enable privacy',
  sync: 'Sync',
  'auto-renew-on': 'Turn on',
  support: 'Get help',
  wait: 'View',
};

export function PortfolioOverview({ report, onOpen, onChanged }: { report: PortfolioReport; onOpen: (id: string) => void; onChanged: () => void }) {
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [all, setAll] = useState(false);
  const peak = Math.max(1, ...report.forecast.map((m) => m.paise));
  const tone = report.score >= 75 ? 'text-emerald-500' : report.score >= 50 ? 'text-amber-500' : 'text-red-500';

  const run = async (action: PortfolioAction) => {
    if (action.kind === 'renew' || action.kind === 'wait') return onOpen(action.serviceId);
    setBusy(action.id);
    const result = action.kind === 'auto-renew-on'
      ? await domainAction('auto-renew', { serviceId: action.serviceId, enabled: true })
      : await domainAction(action.kind, { serviceId: action.serviceId });
    setBusy('');
    setNotice(`${action.domain}: ${result.message}`);
    if (result.ok) onChanged();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Recommended actions</h2>
          <p className={`text-sm font-semibold ${tone}`}>{report.score}/100 · {report.grade}</p>
        </div>
        {notice ? <p role="status" className="mt-2 text-xs text-text-secondary-v4">{notice}</p> : null}
        {report.actions.length === 0 ? <p className="mt-3 text-sm text-text-muted-v4">Everything looks good across your domains.</p> : (
          <ul className="mt-3 divide-y divide-hairline">
            {(all ? report.actions : report.actions.slice(0, 4)).map((action) => {
              const Icon = action.severity === 'critical' ? ShieldAlert : action.severity === 'warning' ? AlertTriangle : Info;
              const color = action.severity === 'critical' ? 'text-red-500' : action.severity === 'warning' ? 'text-amber-500' : 'text-sky-500';
              return (
                <li key={action.id} className="flex items-center gap-3 py-2.5">
                  <Icon className={`h-4 w-4 shrink-0 ${color}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-text-primary-v4">{action.title} <span className="text-text-secondary-v4">· {action.domain}</span></p>
                    <p className="text-xs text-text-muted-v4">{action.detail}</p>
                  </div>
                  {action.kind === 'support' ? (
                    <Link href="/portal/support/" className="v4-btn-secondary px-3 py-1.5 text-xs">{ACTION_LABEL.support}</Link>
                  ) : (
                    <button type="button" disabled={Boolean(busy)} onClick={() => void run(action)} className="v4-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap disabled:opacity-50">
                      {busy === action.id ? 'Working' : ACTION_LABEL[action.kind]}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {report.actions.length > 4 ? (
          <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-xs text-signal">{all ? 'Show less' : `Show all ${report.actions.length}`}</button>
        ) : null}
      </section>
      <section className={card}>
        <h2 className="text-sm font-semibold">Renewal forecast</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div><p className="text-xs text-text-muted-v4">Next 90 days</p><p className="text-lg font-semibold">{formatPaise(report.dueNext90Paise)}</p></div>
          <div><p className="text-xs text-text-muted-v4">Yearly total</p><p className="text-lg font-semibold">{formatPaise(report.annualRenewalPaise)}</p></div>
        </div>
        <div className="mt-4 flex h-24 items-end gap-1" role="img" aria-label="Renewal costs over the next 12 months">
          {report.forecast.map((m) => (
            <div key={m.month} title={`${m.month}: ${m.count} renewals, ${formatPaise(m.paise)}`} className="flex-1 rounded-t bg-signal/70" style={{ height: `${m.paise ? Math.max(8, (m.paise / peak) * 100) : 3}%`, opacity: m.paise ? 1 : 0.25 }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-text-muted-v4">
          <span>{report.forecast[0]?.month}</span><span>{report.forecast[11]?.month}</span>
        </div>
        <p className="mt-2 text-[11px] text-text-muted-v4">Estimates before tax.</p>
      </section>
    </div>
  );
}

const WATCH_LABEL: Record<string, string> = {
  available: 'Available', unregistered: 'Likely available', taken: 'Taken', registered: 'Registered', premium: 'Premium', invalid: 'Invalid', unknown: 'Unknown',
};

export function DomainWatchlist({ rows, onChanged }: { rows: WatchRow[]; onChanged: () => void }) {
  const registrar = useRegistrarLive();
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  const run = async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(true);
    const result = await domainAction(action, payload);
    setBusy(false);
    setNotice(result);
    if (result.ok) {
      if (action === 'watch-add') setDomain('');
      onChanged();
    }
  };
  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Watchlist</h2>
          <p className="text-xs text-text-muted-v4">Save names you want and recheck whether they are available.</p>
        </div>
        {rows.length ? <button type="button" disabled={busy} onClick={() => void run('watch-refresh')} className="v4-btn-secondary px-3 py-1.5 text-xs">Recheck all</button> : null}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run('watch-add', { domain }); }}>
        <input aria-label="Domain to watch" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" className={input} />
        <button type="submit" disabled={busy || !domain.trim()} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">Add</button>
      </form>
      {notice ? <p role="status" className={`text-xs ${notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{notice.message}</p> : null}
      {rows.length ? (
        <ul className="divide-y divide-hairline">
          {rows.map((row) => {
            const open = row.last_status === 'available' || row.last_status === 'unregistered';
            const tld = tldForDomain(row.domain);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-all">{row.domain}</p>
                  <p className={`text-xs ${open ? 'text-emerald-500' : 'text-text-muted-v4'}`}>
                    {WATCH_LABEL[row.last_status] || row.last_status}
                    {row.checked_at ? ` · checked ${new Date(row.checked_at).toLocaleString('en-IN')}` : ''}
                  </p>
                </div>
                {open && tld && registrar.live ? <Link href={domainCheckoutHref(tld.planId, row.domain)} className="v4-btn-primary px-3 py-1.5 text-xs">Register</Link> : null}
                <button type="button" disabled={busy} onClick={() => void run('watch-remove', { domain: row.domain })} className="text-xs text-text-muted-v4 hover:text-red-500">Remove</button>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-text-muted-v4">No saved domains yet.</p>}
    </section>
  );
}

export function DomainDefaults({ preferences, account, onChanged }: { preferences: DomainPreferences; account: DomainAccount | null; onChanged: () => void }) {
  const [prefs, setPrefs] = useState(preferences);
  const [hosts, setHosts] = useState(preferences.nameservers.join('\n'));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  const set = <K extends keyof DomainPreferences>(key: K, value: DomainPreferences[K]) => setPrefs((p) => ({ ...p, [key]: value }));
  const toggle = (key: 'privacy' | 'lockOnRegister' | 'autoRenew', label: string, hint: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1" checked={prefs[key]} onChange={(e) => set(key, e.target.checked)} />
      <span><span className="block text-text-primary-v4">{label}</span><span className="text-xs text-text-muted-v4">{hint}</span></span>
    </label>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <form className={`${card} space-y-4`} onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const result = await domainAction('save-preferences', { preferences: { ...prefs, nameservers: hosts.split(/[\s,]+/).filter(Boolean) } });
        setBusy(false);
        setNotice(result);
        if (result.ok) onChanged();
      }}>
        <h2 className="text-sm font-semibold">Defaults for new domains</h2>
        {toggle('lockOnRegister', 'Lock new domains', 'Turn on transfer lock right after registration.')}
        {toggle('privacy', 'WHOIS privacy', 'Keep contact details private where the extension supports it.')}
        {toggle('autoRenew', 'Renewal billing', 'Issue a renewal invoice before expiry, collected from your wallet or by payment link.')}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-text-muted-v4">Preferred renewal term
            <select value={prefs.defaultYears} onChange={(e) => set('defaultYears', Number(e.target.value))} className={`${input} mt-1`}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y} {y === 1 ? 'year' : 'years'}</option>)}
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">Flag renewals this early
            <select value={prefs.reminderDays} onChange={(e) => set('reminderDays', Number(e.target.value))} className={`${input} mt-1`}>
              {[7, 14, 30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d} days</option>)}
            </select>
          </label>
        </div>
        <label className="block text-xs text-text-muted-v4">Default nameservers (optional)
          <textarea value={hosts} onChange={(e) => setHosts(e.target.value)} rows={3} placeholder={'ns1.example.com\nns2.example.com'} className={`${input} mt-1 font-mono`} />
        </label>
        <button type="submit" disabled={busy} className="v4-btn-primary px-4 py-2 text-sm disabled:opacity-50">{busy ? 'Saving' : 'Save defaults'}</button>
        {notice ? <p role="status" className={`text-xs ${notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{notice.message}</p> : null}
      </form>
      {account ? (
        <section className={`${card} h-fit space-y-3`}>
          <h2 className="text-sm font-semibold">Your domain account</h2>
          <div>
            <div className="flex justify-between text-sm"><span className="text-text-muted-v4">Domains used</span><span>{account.ownedDomains} / {account.maxDomains}</span></div>
            <div className="mt-2 h-2 rounded-full bg-ink-surface-2"><div className="h-2 rounded-full bg-signal" style={{ width: `${Math.min(100, account.maxDomains ? (account.ownedDomains / account.maxDomains) * 100 : 100)}%` }} /></div>
          </div>
          <div className="flex justify-between text-sm"><span className="text-text-muted-v4">Pricing</span><span>{account.discountBps ? `${account.label || 'Custom'} · ${account.discountBps / 100}% off` : account.label || 'Standard'}</span></div>
          {account.purchaseBlocked ? <p className="text-xs text-red-500">Domain purchases are paused on this account.</p> : null}
          {account.transferOutBlocked ? <p className="text-xs text-amber-500">Transfers out are paused on this account.</p> : null}
          {account.changesBlocked ? <p className="text-xs text-amber-500">Domain changes are paused on this account.</p> : null}
          {account.dnsBlocked ? <p className="text-xs text-amber-500">DNS changes are paused on this account.</p> : null}
          <Link href="/vaulthost/domains/pricing/" className="inline-block text-xs text-signal">View domain pricing</Link>
        </section>
      ) : null}
    </div>
  );
}

export function DomainLabels({ serviceId, tags, note, onChanged }: { serviceId: string; tags: string[]; note: string; onChanged: () => void }) {
  const [tagText, setTagText] = useState(tags.join(', '));
  const [text, setText] = useState(note);
  const [notice, setNotice] = useState<DomainActionResult | null>(null);
  return (
    <form className={`${card} space-y-3`} onSubmit={async (e) => {
      e.preventDefault();
      const result = await domainAction('save-label', { serviceId, tags: tagText, note: text });
      setNotice(result);
      if (result.ok) onChanged();
    }}>
      <h3 className="text-sm font-semibold">Tags and notes</h3>
      <input aria-label="Tags" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="client, production" className={input} />
      <textarea aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500} placeholder="Private note" className={input} />
      <button type="submit" className="v4-btn-secondary px-3 py-1.5 text-xs">Save</button>
      {notice ? <p role="status" className={`text-xs ${notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{notice.message}</p> : null}
    </form>
  );
}
