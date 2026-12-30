'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { useDomainPricing, useRegistrarLive } from '@/components/domains/use-domain-pricing';
import { cleanDomainInput, domainCheckoutHref, tldForDomain } from '@/lib/domains/catalog';
import { quoteDomain } from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

type TransferRow = {
  id: string;
  service_id?: string | null;
  domain: string;
  status: string;
  response_detail?: string | null;
  created_at?: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'Awaiting payment',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  pending: 'In review',
  completed: 'Submitted to registrar',
  failed: 'Needs attention',
};

export function TransferRequestForm({ embedded = false }: { embedded?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [domain, setDomain] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [rows, setRows] = useState<TransferRow[]>([]);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        setSignedIn(false);
        return;
      }
      setSignedIn(true);
      const res = await fetch('/api/portal/domains/', { cache: 'no-store' });
      const body = (await res.json().catch(() => ({}))) as { transfers?: TransferRow[] };
      setRows(Array.isArray(body.transfers) ? body.transfers : []);
    } catch {
      setSignedIn(false);
    }
  }, []);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('domain');
    if (initial) setDomain(initial);
    void load();
  }, [load]);

  const name = cleanDomainInput(domain);
  const book = useDomainPricing();
  const registrar = useRegistrarLive();
  const supported = name.includes('.') ? tldForDomain(name) : undefined;
  const quote = supported ? quoteDomain(book, supported.planId, 'transfer', 1) : null;

  const cancel = async (transferId: string) => {
    const res = await fetch('/api/portal/domains/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'transfer-cancel', transferId }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setMessage(res?.ok ? { ok: true, text: 'Transfer request cancelled.' } : { ok: false, text: body?.error || 'Transfer could not be cancelled.' });
    await load();
  };

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/portal/domains/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transfer-request', domain: name, authCode }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; transferId?: string; planId?: string; paymentRequired?: boolean };
      if (!res.ok) setMessage({ ok: false, text: body.error || 'Transfer request was not saved.' });
      else if (body.paymentRequired && body.planId && body.transferId) {
        window.location.href = domainCheckoutHref(body.planId, name, 1, undefined, body.transferId);
        return;
      } else {
        setMessage({ ok: true, text: 'Transfer request received. Our team will review it and submit it to the registrar.' });
        setAuthCode('');
        await load();
      }
    } catch {
      setMessage({ ok: false, text: 'Transfer request was not saved.' });
    }
    setBusy(false);
  };

  const loginHref = `/portal/login?redirect=${encodeURIComponent(`/vaulthost/domains/transfer/${name ? `?domain=${name}` : ''}`)}`;

  return (
    <div className={embedded ? 'space-y-4' : 'vh-card rounded-2xl border border-hairline bg-ink-surface p-5 sm:p-7 space-y-5'}>
      <div>
        <h2 className="text-lg font-medium text-text-primary-v4">Transfer a domain</h2>
        <p className="mt-1 text-sm text-text-secondary-v4">Enter the domain and the authorization code from your current registrar.</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <label htmlFor="transfer-domain" className="text-sm text-text-secondary-v4">Domain name</label>
          <input id="transfer-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" autoComplete="off" spellCheck={false} className="mt-1 w-full rounded-btn bg-ink border border-hairline px-3 py-2.5 text-sm text-text-primary-v4" />
          {quote ? (
            <p className="mt-2 rounded-lg border border-hairline px-3 py-2 text-xs text-text-secondary-v4">
              Transfer price <span className="font-semibold text-text-primary-v4">{formatPaise(quote.totalPaise)}</span> including one year. Renews at {formatPaise(quote.nextRenewalPaise)}/yr.
            </p>
          ) : null}
          {name.includes('.') && !supported ? (
            <p className="mt-1 text-xs text-amber-500">This extension is not in our standard list. Our team will confirm whether it can be transferred.</p>
          ) : null}
        </div>
        {signedIn ? (
          <>
            <div>
              <label htmlFor="transfer-code" className="text-sm text-text-secondary-v4">Authorization code</label>
              <div className="relative mt-1">
                <input id="transfer-code" value={authCode} onChange={(e) => setAuthCode(e.target.value)} type={showCode ? 'text' : 'password'} autoComplete="off" placeholder="EPP or transfer code" className="w-full rounded-btn bg-ink border border-hairline px-3 py-2.5 pr-10 text-sm text-text-primary-v4" />
                <button type="button" onClick={() => setShowCode((v) => !v)} aria-label={showCode ? 'Hide code' : 'Show code'} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted-v4">
                  {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-text-muted-v4">The code is kept for submission and is not displayed again.</p>
            </div>
            <button type="submit" disabled={busy || !registrar.live || !name.includes('.') || authCode.trim().length < 6} className="v4-btn-primary px-5 py-2.5 text-sm disabled:opacity-50">
              {busy ? 'Checking' : quote ? 'Continue to payment' : 'Submit transfer request'}
            </button>
            {!registrar.live ? <p className="text-xs text-amber-500">{registrar.message || 'Transfers are paused until the registrar connector is live.'}</p> : null}
          </>
        ) : signedIn === false ? (
          <Link href={loginHref} className="v4-btn-primary inline-flex px-5 py-2.5 text-sm">Sign in to continue</Link>
        ) : (
          <p className="text-sm text-text-muted-v4">Checking your account…</p>
        )}
      </form>
      {message ? <p role="status" className={`text-sm ${message.ok ? 'text-emerald-500' : 'text-red-500'}`}>{message.text}</p> : null}

      {signedIn ? (
        <div className="border-t border-hairline pt-4">
          <h3 className="text-sm font-medium text-text-primary-v4">Your transfer requests</h3>
          {rows.length ? (
            <ul className="mt-3 divide-y divide-hairline">
              {rows.map((row) => (
                <li key={row.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <p className="text-sm font-medium text-text-primary-v4">{row.domain}</p>
                    <p className="text-xs text-text-muted-v4">
                      {row.created_at ? new Date(row.created_at).toLocaleDateString('en-IN') : ''}
                      {row.response_detail ? ` · ${row.response_detail}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs rounded-full border border-hairline px-2.5 py-1 text-text-secondary-v4">{STATUS_LABEL[row.status] || row.status}</span>
                    {row.status === 'awaiting_payment' && registrar.live && tldForDomain(row.domain) ? (
                      <Link href={domainCheckoutHref(tldForDomain(row.domain)!.planId, row.domain, 1, undefined, row.id)} className="v4-btn-primary px-3 py-1 text-xs">Pay now</Link>
                    ) : null}
                    {!row.service_id && ['awaiting_payment', 'pending', 'failed'].includes(row.status) ? (
                      <button type="button" onClick={() => void cancel(row.id)} className="text-xs text-text-muted-v4 hover:text-red-500">Cancel</button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-muted-v4">No transfer requests yet.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
