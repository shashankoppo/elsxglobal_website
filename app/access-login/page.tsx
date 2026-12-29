'use client';

import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';

type Info = { name: string; team: string; host: string; otp: boolean; portal: boolean; signedInAs: string | null };

const input = 'mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400';
const primary = 'flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60';

export default function AccessLoginPage() {
  const [params, setParams] = useState({ app: '', state: '' });
  const [info, setInfo] = useState<Info | null>(null);
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<{ session: string; expiresAt: string } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const next = { app: q.get('app') || '', state: q.get('state') || '' };
    setParams(next);
    fetch(`/api/access/login?app=${encodeURIComponent(next.app)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error?.message || 'Application not found.');
        setInfo(json.data);
      })
      .catch((e: Error) => setFatal(e.message));
  }, []);

  const submit = async (action: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/access/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...params, action, email, code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Sign-in failed.');
      if (json.data.redirect) {
        window.location.assign(json.data.redirect);
        return;
      }
      if (json.data.session) setSession(json.data);
      if (json.data.sent) setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    }
    setBusy(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0d12] p-4 text-slate-200">
      <div className="w-full max-w-sm space-y-5 rounded-2xl border border-white/10 bg-[#12151d] p-6">
        <ShieldCheck className="h-8 w-8 text-sky-400" aria-hidden />
        {fatal ? <p className="text-sm">{fatal}</p> : !info ? <Loader2 className="h-5 w-5 animate-spin" /> : (
          <>
            <div>
              {info.team ? <p className="text-xs uppercase tracking-wide text-slate-400">{info.team}</p> : null}
              <h1 className="mt-1 text-xl font-semibold text-white">Sign in to {info.name}</h1>
              {info.host ? <p className="mt-1 text-xs text-slate-400">{info.host}</p> : null}
            </div>
            {session ? (
              <div className="space-y-3 text-sm">
                <p>Use this session with the connector. It expires {new Date(session.expiresAt).toLocaleString()}.</p>
                <code className="block break-all rounded-lg bg-black/40 p-3 text-xs">{session.session}</code>
                <button type="button" className={primary} onClick={() => void navigator.clipboard.writeText(session.session)}>Copy session</button>
              </div>
            ) : (
              <>
                {info.portal ? (
                  info.signedInAs ? (
                    <button type="button" className={primary} disabled={busy} onClick={() => void submit('portal')}>Continue as {info.signedInAs}</button>
                  ) : (
                    <a className="block w-full rounded-lg border border-white/15 px-4 py-2.5 text-center text-sm hover:bg-white/5"
                      href={`/portal/login?redirect=${encodeURIComponent(`/access-login?app=${params.app}${params.state ? `&state=${params.state}` : ''}`)}`}>
                      Sign in with your account
                    </a>
                  )
                ) : null}
                {info.otp ? (
                  <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(sent ? 'verify_code' : 'send_code'); }}>
                    <label className="block text-sm">Email
                      <input className={input} type="email" required autoComplete="email" value={email} readOnly={sent} onChange={(e) => setEmail(e.target.value)} />
                    </label>
                    {sent ? (
                      <label className="block text-sm">Code
                        <input className={`${input} text-center font-mono tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                        <span className="mt-1 block text-xs text-slate-400">If this address has access, a 6-digit code is on its way.</span>
                      </label>
                    ) : null}
                    <button type="submit" className={primary} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{sent ? 'Sign in' : 'Send code'}</button>
                    {sent ? <button type="button" className="w-full text-xs text-slate-400 hover:text-white" onClick={() => { setSent(false); setCode(''); }}>Use a different email</button> : null}
                  </form>
                ) : null}
                {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
