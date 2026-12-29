'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, RefreshCw, Trash2, TriangleAlert, XCircle } from 'lucide-react';

export type DomainTransport = (action: string, payload?: Record<string, unknown>) => Promise<Record<string, any>>; /* JSON API body */

export const portalTransport: DomainTransport = async (action, payload = {}) => {
  const res = await fetch('/api/portal/domains/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'That domain action did not complete.');
  return body;
};

export const fieldCls = 'w-full rounded-btn bg-ink border border-hairline px-3 py-2 text-sm text-text-primary-v4';
export const primaryCls = 'v4-btn-primary px-4 py-2 text-sm disabled:opacity-50';
export const secondaryCls = 'v4-btn-secondary px-3 py-2 text-sm disabled:opacity-50';

function useResource<T>(transport: DomainTransport, serviceId: string, listAction: string, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    setError('');
    try {
      const body = await transport(listAction, { serviceId });
      setData((body.data ?? []) as T);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load.');
    }
  }, [transport, serviceId, listAction]);
  useEffect(() => { if (enabled) void load(); }, [enabled, load]);
  const run = async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(true);
    setNotice(null);
    try {
      const body = await transport(action, { serviceId, data: payload });
      if (body.data != null) setData(body.data as T); else await load();
      setNotice({ ok: true, text: body.message || 'Saved.' });
      return true;
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { data, error, busy, notice, load, run };
}

function Shell({ r, children }: { r: { data: unknown; error: string; notice: { ok: boolean; text: string } | null; load: () => Promise<void> }; children: ReactNode }) {
  if (r.error) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline p-3 text-sm text-text-secondary-v4">
        {r.error}<button type="button" onClick={() => void r.load()} className="text-signal">Retry</button>
      </div>
    );
  }
  if (r.data == null) return <p className="text-sm text-text-muted-v4">Loading…</p>;
  return (
    <div className="space-y-3">
      {r.notice ? <p role="status" className={`text-sm ${r.notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{r.notice.text}</p> : null}
      {children}
    </div>
  );
}

type Props = { transport: DomainTransport; serviceId: string; domain: string };

export function DnssecPanel({ transport, serviceId }: Props) {
  type Ds = { digest: string; keyTag: number; digestType: number; algorithm: number };
  const r = useResource<Ds[]>(transport, serviceId, 'dnssec-list', true);
  const [draft, setDraft] = useState({ keyTag: '', algorithm: '13', digestType: '2', digest: '' });
  return (
    <Shell r={r}>
      <p className="text-sm text-text-secondary-v4">Add the DS record from your DNS provider to sign this domain. A wrong record makes the domain unreachable.</p>
      {(r.data || []).map((d) => (
        <div key={`${d.keyTag}-${d.digest}`} className="flex items-center justify-between gap-3 rounded-xl border border-hairline p-3 text-xs">
          <div className="min-w-0"><p className="font-medium">Key tag {d.keyTag} · Algorithm {d.algorithm} · Digest type {d.digestType}</p><p className="break-all font-mono text-text-muted-v4">{d.digest}</p></div>
          <button type="button" aria-label={`Remove DS record ${d.keyTag}`} disabled={r.busy} onClick={() => { if (window.confirm('Remove this DNSSEC record?')) void r.run('dnssec-delete', d); }} className="p-1.5 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      {r.data?.length === 0 ? <p className="text-sm text-text-muted-v4">DNSSEC is not enabled.</p> : null}
      <form className="grid gap-2 rounded-xl border border-hairline bg-ink-surface p-3 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); if (await r.run('dnssec-add', draft)) setDraft({ ...draft, keyTag: '', digest: '' }); }}>
        <label className="text-xs text-text-muted-v4">Key tag<input required type="number" min={0} max={65535} value={draft.keyTag} onChange={(e) => setDraft({ ...draft, keyTag: e.target.value })} className={`${fieldCls} mt-1`} /></label>
        <label className="text-xs text-text-muted-v4">Algorithm
          <select value={draft.algorithm} onChange={(e) => setDraft({ ...draft, algorithm: e.target.value })} className={`${fieldCls} mt-1`}>
            {[['8', '8 RSA/SHA-256'], ['10', '10 RSA/SHA-512'], ['13', '13 ECDSA P-256'], ['14', '14 ECDSA P-384'], ['15', '15 Ed25519'], ['16', '16 Ed448']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="text-xs text-text-muted-v4">Digest type
          <select value={draft.digestType} onChange={(e) => setDraft({ ...draft, digestType: e.target.value })} className={`${fieldCls} mt-1`}>
            <option value="2">2 SHA-256</option><option value="4">4 SHA-384</option><option value="1">1 SHA-1</option>
          </select>
        </label>
        <label className="text-xs text-text-muted-v4 sm:col-span-3">Digest<input required value={draft.digest} onChange={(e) => setDraft({ ...draft, digest: e.target.value })} className={`${fieldCls} mt-1 font-mono`} /></label>
        <div><button type="submit" disabled={r.busy} className={primaryCls}>Add DS record</button></div>
      </form>
    </Shell>
  );
}

export function GluePanel({ transport, serviceId, domain }: Props) {
  const r = useResource<Array<{ host: string; ips: string[] }>>(transport, serviceId, 'glue-list', true);
  const [draft, setDraft] = useState({ host: '', ips: '', currentHost: '' });
  const label = (h: string) => (h.endsWith(`.${domain}`) ? h.slice(0, -(domain.length + 1)) : h);
  return (
    <div className="space-y-3 border-t border-hairline pt-4">
      <h4 className="text-sm font-semibold">Child nameservers</h4>
      <p className="text-xs text-text-muted-v4">Register your own nameserver hosts, such as ns1.{domain}.</p>
      <Shell r={r}>
        {(r.data || []).map((g) => (
          <div key={g.host} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline p-3 text-sm">
            <div className="min-w-0"><p className="font-medium break-all">{label(g.host)}.{domain}</p><p className="text-xs text-text-muted-v4 break-all">{g.ips.join(', ')}</p></div>
            <div className="flex gap-2">
              <button type="button" className="text-xs text-signal" onClick={() => setDraft({ host: label(g.host), ips: g.ips.join(', '), currentHost: label(g.host) })}>Edit</button>
              <button type="button" aria-label={`Remove ${g.host}`} disabled={r.busy} onClick={() => { if (window.confirm(`Remove ${label(g.host)}.${domain}?`)) void r.run('glue-delete', { host: label(g.host) }); }} className="hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
        <form className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]" onSubmit={async (e) => { e.preventDefault(); if (await r.run('glue-save', draft)) setDraft({ host: '', ips: '', currentHost: '' }); }}>
          <input aria-label="Host label" required placeholder="ns1" value={draft.host} onChange={(e) => setDraft({ ...draft, host: e.target.value })} className={fieldCls} />
          <input aria-label="IP addresses" required placeholder="IP addresses, comma separated" value={draft.ips} onChange={(e) => setDraft({ ...draft, ips: e.target.value })} className={fieldCls} />
          <button type="submit" disabled={r.busy} className={secondaryCls}>{draft.currentHost ? 'Update' : 'Add'}</button>
        </form>
      </Shell>
    </div>
  );
}

export function ForwardingPanel({ transport, serviceId, domain, forwardUrl, forwardType, onDone }: Props & { forwardUrl?: string | null; forwardType?: string | null; onDone: () => void }) {
  const mail = useResource<Array<{ email: string; forwardsTo: string[] }>>(transport, serviceId, 'email-forward-list', true);
  const [fwd, setFwd] = useState({ url: '', method: '301', subdomain: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [box, setBox] = useState({ email: '', forwardsTo: '' });
  const forward = async (action: string) => {
    setBusy(true);
    try {
      const body = await transport(action, { serviceId, data: fwd });
      setNotice({ ok: true, text: body.message });
      onDone();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed.' });
    }
    setBusy(false);
  };
  const local = (e: string) => e.split('@')[0];
  return (
    <div className="space-y-6">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (fwd.subdomain || window.confirm('Forwarding the root domain replaces its current website records. Continue?')) void forward('forward-set'); }}>
        <h4 className="text-sm font-semibold">URL forwarding</h4>
        {forwardUrl ? <p className="text-sm text-text-secondary-v4 break-all">Currently forwards to {forwardUrl}{forwardType ? ` (${forwardType})` : ''}.</p> : <p className="text-xs text-text-muted-v4">Send visitors to another website. Works with the default registrar nameservers.</p>}
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_1fr]">
          <input aria-label="Subdomain" placeholder="Root (or subdomain)" value={fwd.subdomain} onChange={(e) => setFwd({ ...fwd, subdomain: e.target.value })} className={fieldCls} />
          <input aria-label="Destination URL" required placeholder="https://example.org" value={fwd.url} onChange={(e) => setFwd({ ...fwd, url: e.target.value })} className={fieldCls} />
          <select aria-label="Redirect type" value={fwd.method} onChange={(e) => setFwd({ ...fwd, method: e.target.value })} className={fieldCls}>
            <option value="301">301 permanent</option><option value="302">302 temporary</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className={primaryCls}>Save forwarding</button>
          {fwd.subdomain ? <button type="button" disabled={busy} onClick={() => void forward('forward-delete')} className={secondaryCls}>Remove subdomain forward</button> : null}
        </div>
        {forwardUrl ? <p className="text-xs text-text-muted-v4">To stop root forwarding, point the root A record back to your website in DNS records.</p> : null}
        {notice ? <p role="status" className={`text-sm ${notice.ok ? 'text-emerald-500' : 'text-red-500'}`}>{notice.text}</p> : null}
      </form>
      <div className="space-y-3 border-t border-hairline pt-4">
        <h4 className="text-sm font-semibold">Email forwarding</h4>
        <Shell r={mail}>
          {(mail.data || []).map((m) => (
            <div key={m.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline p-3 text-sm">
              <div className="min-w-0"><p className="font-medium break-all">{local(m.email)}@{domain}</p><p className="text-xs text-text-muted-v4 break-all">→ {m.forwardsTo.join(', ')}</p></div>
              <div className="flex gap-2">
                <button type="button" className="text-xs text-signal" onClick={() => setBox({ email: local(m.email), forwardsTo: m.forwardsTo.join(', ') })}>Edit</button>
                <button type="button" aria-label={`Remove ${m.email}`} disabled={mail.busy} onClick={() => { if (window.confirm('Remove this email forward?')) void mail.run('email-forward-delete', { email: local(m.email) }); }} className="hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
          <form className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]" onSubmit={async (e) => { e.preventDefault(); if (await mail.run('email-forward-save', box)) setBox({ email: '', forwardsTo: '' }); }}>
            <input aria-label="Mailbox" required placeholder="hello (or * for all)" value={box.email} onChange={(e) => setBox({ ...box, email: e.target.value })} className={fieldCls} />
            <input aria-label="Forward to" required placeholder="Destination addresses, up to 5" value={box.forwardsTo} onChange={(e) => setBox({ ...box, forwardsTo: e.target.value })} className={fieldCls} />
            <button type="submit" disabled={mail.busy} className={secondaryCls}>Save</button>
          </form>
        </Shell>
      </div>
    </div>
  );
}

type Health = { score: number; checkedAt: string; checks: Array<{ id: string; label: string; state: 'pass' | 'warn' | 'fail' | 'info'; detail: string }> };
const HEALTH_ICON = { pass: [CheckCircle2, 'text-emerald-500'], warn: [TriangleAlert, 'text-amber-500'], fail: [XCircle, 'text-red-500'], info: [Info, 'text-sky-500'] } as const;

export function HealthPanel({ transport, serviceId }: Props) {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = useCallback(async () => {
    setBusy(true);
    setError('');
    try { setHealth((await transport('health', { serviceId })).health); } catch (e) { setError(e instanceof Error ? e.message : 'Health check failed.'); }
    setBusy(false);
  }, [transport, serviceId]);
  useEffect(() => { void run(); }, [run]);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm">{health ? <><span className="text-2xl font-semibold">{health.score}</span><span className="text-text-muted-v4">/100 DNS health</span></> : busy ? 'Checking live DNS…' : ''}</p>
        <button type="button" disabled={busy} onClick={() => void run()} className={`${secondaryCls} inline-flex items-center gap-1.5`}><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Recheck</button>
      </div>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
      <ul className="divide-y divide-hairline">
        {health?.checks.map((c) => {
          const [Icon, tone] = HEALTH_ICON[c.state];
          return (
            <li key={c.id} className="flex gap-3 py-2.5">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-label={c.state} />
              <div className="min-w-0"><p className="text-sm font-medium">{c.label}</p><p className="break-all text-xs text-text-muted-v4">{c.detail}</p></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TransferProgress({ transport, serviceId }: Props) {
  const r = useResource<{ status: string; date: string; message: string }>(transport, serviceId, 'transfer-status', true);
  const [code, setCode] = useState('');
  return (
    <div className="space-y-3 rounded-xl border border-hairline p-4">
      <h4 className="text-sm font-semibold">Transfer progress</h4>
      <Shell r={r}>
        <p className="text-sm">{r.data?.status || 'Unknown'}{r.data?.date ? <span className="text-text-muted-v4"> · {r.data.date}</span> : null}</p>
        {r.data?.message ? <p className="text-xs text-text-muted-v4">{r.data.message}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={r.busy} onClick={() => void r.run('transfer-resend')} className={secondaryCls}>Resend approval email</button>
          <button type="button" disabled={r.busy} onClick={() => void r.run('transfer-resubmit')} className={secondaryCls}>Resubmit to registry</button>
        </div>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await r.run('transfer-code', { authCode: code })) setCode(''); }}>
          <input type="password" autoComplete="off" aria-label="New authorization code" placeholder="New authorization code" value={code} onChange={(e) => setCode(e.target.value)} className={fieldCls} />
          <button type="submit" disabled={r.busy || code.length < 6} className={secondaryCls}>Update</button>
        </form>
      </Shell>
    </div>
  );
}
