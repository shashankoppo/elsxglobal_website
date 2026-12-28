'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';

type TransferRow = {
  id: string;
  domain: string;
  status: string;
  response_detail?: string | null;
  created_at?: string | null;
};

export function TransferRequestForm() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [domain, setDomain] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState<TransferRow[]>([]);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setSignedIn(false);
      return;
    }
    setSignedIn(true);
    const res = await fetch('/api/portal/domains/');
    const body = (await res.json().catch(() => ({}))) as { transfers?: TransferRow[] };
    setRows(Array.isArray(body.transfers) ? body.transfers : []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/portal/domains/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transfer-request', domain, authCode }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) setMessage(body.error || 'Transfer request was not saved.');
      else {
        setMessage(body.message || 'Transfer request saved.');
        setAuthCode('');
        await load();
      }
    } catch {
      setMessage('Transfer request was not saved.');
    }
    setBusy(false);
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="rounded-2xl border border-hairline bg-ink p-5 space-y-3">
        <h2 className="text-lg font-medium text-text-primary-v4">Request a transfer in</h2>
        <p className="text-sm text-text-secondary-v4">
          Sign in, unlock the name at the current registrar, and submit the authorization code.
          Staff review the request before NameSilo is charged. The code is stored for that submission and is not shown again.
        </p>
        {signedIn === false ? (
          <p className="text-sm text-text-secondary-v4">
            <Link href="/portal/login?redirect=/vaulthost/domains/transfer/" className="underline">Sign in</Link> to submit a transfer request.
          </p>
        ) : null}
        {signedIn ? (
          <>
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="example.com"
              className="w-full rounded-btn bg-ink-surface border border-hairline px-3 py-2 text-sm"
            />
            <input
              value={authCode}
              onChange={(e) => setAuthCode(e.target.value)}
              placeholder="Authorization code"
              type="password"
              className="w-full rounded-btn bg-ink-surface border border-hairline px-3 py-2 text-sm"
            />
            <button type="button" onClick={() => void submit()} disabled={busy || !domain.trim() || authCode.trim().length < 6} className="v4-btn-primary text-xs px-4 py-2 rounded-btn disabled:opacity-50">
              {busy ? 'Saving' : 'Submit transfer request'}
            </button>
            {rows.length ? (
              <ul className="text-sm text-text-secondary-v4 space-y-1">
                {rows.map((row) => (
                  <li key={row.id}>{row.domain} · {row.status}{row.response_detail ? ` · ${row.response_detail}` : ''}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted-v4">No transfer requests on this account yet.</p>
            )}
          </>
        ) : null}
        {message ? <p className="text-sm text-text-secondary-v4">{message}</p> : null}
      </div>
    </section>
  );
}
