'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, ShieldCheck } from 'lucide-react';

type Brand = { color: string; logo: string; message: string; support: string };
type Info = {
  name: string;
  description: string;
  team: string;
  host: string;
  otp: boolean;
  portal: boolean;
  idps: Array<{ id: string; name: string; provider: string }>;
  autoRedirect: boolean;
  signedInAs: string | null;
  continueAs: string | null;
  lockdown: boolean;
  brand: Brand;
};
type Params = { app: string; state: string; oidc: string; launcher: boolean };
type Step = { step: 'purpose' | 'request'; ticket: string; email: string; pending?: boolean };

const input = 'mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400';
const primary = 'flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90 disabled:opacity-60';
const secondary = 'flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm text-white hover:bg-white/5 disabled:opacity-60';

const ERRORS: Record<string, string> = {
  expired: 'That sign-in expired. Try again.',
  cancelled: 'Sign-in was cancelled.',
  idp: 'Your identity provider could not complete sign-in.',
  busy: 'Too many attempts. Wait a minute and try again.',
};

export default function AccessLoginPage() {
  const [params, setParams] = useState<Params>({ app: '', state: '', oidc: '', launcher: false });
  const [info, setInfo] = useState<Info | null>(null);
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [requested, setRequested] = useState(false);
  const [session, setSession] = useState<{ session: string; expiresAt: string } | null>(null);
  const started = useRef(false);

  const submit = async (action: string, extra: Record<string, unknown> = {}, base: Params = params) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/access/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...base, action, email, code, reason, ...extra }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (action === 'resume' || action === 'purpose' || action === 'request') setStep(null);
        throw new Error(json.error?.message || 'Sign-in failed.');
      }
      const d = json.data;
      if (d.redirect) {
        window.location.assign(d.redirect);
        return;
      }
      if (d.session) { setStep(null); setSession(d); }
      if (d.sent) setSent(true);
      if (d.step) setStep(d);
      if (d.error) setError(d.error);
      if (d.requested) { setStep(null); setRequested(true); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    }
    setBusy(false);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = new URLSearchParams(window.location.search);
    const next: Params = { app: q.get('app') || '', state: q.get('state') || '', oidc: q.get('oidc') || '', launcher: q.get('launcher') === '1' };
    const ticket = q.get('ticket') || '';
    const failure = ERRORS[q.get('error') || ''] || '';
    setParams(next);
    if (failure) setError(failure);
    if (ticket || failure) {
      q.delete('ticket');
      q.delete('error');
      window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`);
    }
    if (!next.app) {
      setFatal(failure || 'Application not found.');
      return;
    }
    fetch(`/api/access/login?app=${encodeURIComponent(next.app)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error?.message || 'Application not found.');
        const data = json.data as Info;
        setInfo(data);
        if (ticket) void submit('resume', { ticket }, next);
        else if (!failure && data.autoRedirect && data.idps.length === 1 && !data.continueAs && !data.lockdown) void submit('idp', { idp: data.idps[0].id }, next);
      })
      .catch((e: Error) => setFatal(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accent = info?.brand.color ? { backgroundColor: info.brand.color, color: '#fff' } : undefined;
  const back = `/access-login?${new URLSearchParams(Object.entries({ app: params.app, state: params.state, oidc: params.oidc, launcher: params.launcher ? '1' : '' }).filter(([, v]) => v)).toString()}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0d12] p-4 text-slate-200">
      <div className="w-full max-w-sm space-y-5 rounded-2xl border border-white/10 bg-[#12151d] p-6 shadow-2xl">
        {info?.brand.logo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={info.brand.logo} alt="" className="h-9 max-w-[160px] object-contain" referrerPolicy="no-referrer" />
          : <ShieldCheck className="h-8 w-8 text-sky-400" style={info?.brand.color ? { color: info.brand.color } : undefined} aria-hidden />}
        {fatal ? <p className="text-sm">{fatal}</p> : !info ? <Loader2 className="h-5 w-5 animate-spin" /> : (
          <>
            <div>
              {info.team ? <p className="text-xs uppercase tracking-wide text-slate-400">{info.team}</p> : null}
              <h1 className="mt-1 text-xl font-semibold text-white">{params.launcher ? `Sign in to ${info.team || 'your apps'}` : `Sign in to ${info.name}`}</h1>
              {!params.launcher && info.host ? <p className="mt-1 text-xs text-slate-400">{info.host}</p> : null}
              {!params.launcher && info.description ? <p className="mt-2 text-sm text-slate-300">{info.description}</p> : null}
              {info.brand.message ? <p className="mt-3 rounded-lg bg-white/5 p-3 text-xs text-slate-300">{info.brand.message}</p> : null}
            </div>
            {info.lockdown ? (
              <p role="alert" className="text-sm text-red-300">Access is temporarily suspended by your administrator.</p>
            ) : requested ? (
              <div className="space-y-2 text-sm">
                <CheckCircle2 className="h-6 w-6 text-emerald-400" aria-hidden />
                <p className="font-medium text-white">Access request sent</p>
                <p>You will get an email when it is reviewed. Then open this application again.</p>
              </div>
            ) : step ? (
              step.pending ? (
                <p className="text-sm">Your access request for {step.email} is waiting for approval.</p>
              ) : (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(step.step, { ticket: step.ticket }); }}>
                  <p className="text-sm text-slate-300">
                    {step.step === 'request' ? `${step.email}, this application needs approval before you can enter.` : `${step.email}, tell us why you need access right now.`}
                  </p>
                  <label className="block text-sm">Reason
                    <textarea className={input} rows={3} required minLength={5} maxLength={240} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Investigating ticket 1234" />
                  </label>
                  <button type="submit" className={primary} style={accent} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{step.step === 'request' ? 'Request access' : 'Continue'}</button>
                </form>
              )
            ) : session ? (
              <div className="space-y-3 text-sm">
                <p>Use this session with the connector. It expires {new Date(session.expiresAt).toLocaleString()}.</p>
                <code className="block break-all rounded-lg bg-black/40 p-3 text-xs">{session.session}</code>
                <button type="button" className={primary} style={accent} onClick={() => void navigator.clipboard.writeText(session.session)}>Copy session</button>
              </div>
            ) : (
              <div className="space-y-3">
                {info.continueAs && !params.launcher ? (
                  <button type="button" className={primary} style={accent} disabled={busy} onClick={() => void submit('continue')}>Continue as {info.continueAs}</button>
                ) : null}
                {info.idps.map((idp) => (
                  <button key={idp.id} type="button" className={secondary} disabled={busy} onClick={() => void submit('idp', { idp: idp.id })}>
                    <KeyRound className="h-4 w-4" aria-hidden />Continue with {idp.name}
                  </button>
                ))}
                {info.portal ? (
                  info.signedInAs ? (
                    <button type="button" className={info.continueAs ? secondary : primary} style={info.continueAs ? undefined : accent} disabled={busy} onClick={() => void submit('portal')}>Use account {info.signedInAs}</button>
                  ) : (
                    <a className={secondary} href={`/portal/login?redirect=${encodeURIComponent(back)}`}>Sign in with your account</a>
                  )
                ) : null}
                {info.otp && !params.launcher ? (
                  <form className="space-y-3 pt-1" onSubmit={(e) => { e.preventDefault(); void submit(sent ? 'verify_code' : 'send_code'); }}>
                    {info.idps.length || info.portal ? <p className="text-center text-xs text-slate-500">or use an email code</p> : null}
                    <label className="block text-sm">Email
                      <input className={input} type="email" required autoComplete="email" value={email} readOnly={sent} onChange={(e) => setEmail(e.target.value)} />
                    </label>
                    {sent ? (
                      <label className="block text-sm">Code
                        <input className={`${input} text-center font-mono tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                        <span className="mt-1 block text-xs text-slate-400">If this address has access, a 6-digit code is on its way.</span>
                      </label>
                    ) : null}
                    <button type="submit" className={primary} style={accent} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{sent ? 'Sign in' : 'Send code'}</button>
                    {sent ? <button type="button" className="w-full text-xs text-slate-400 hover:text-white" onClick={() => { setSent(false); setCode(''); }}>Use a different email</button> : null}
                  </form>
                ) : null}
                {busy && !info.otp ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : null}
              </div>
            )}
            {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
            {info.brand.support ? <a className="block text-center text-xs text-slate-400 underline" href={info.brand.support} target="_blank" rel="noreferrer">Need help?</a> : null}
          </>
        )}
      </div>
    </main>
  );
}
