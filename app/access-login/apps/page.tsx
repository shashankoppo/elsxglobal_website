'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppWindow, Loader2, LogOut, Search, ShieldCheck } from 'lucide-react';

type LauncherApp = { id: string; name: string; kind: string; description: string; category: string; url: string; approval: boolean };
type Data = {
  team: string;
  brand: { color: string; logo: string; message: string; support: string };
  anchor: string | null;
  otp: boolean;
  email: string | null;
  apps: LauncherApp[];
};

const input = 'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white outline-none focus:border-sky-400';
const primary = 'flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90 disabled:opacity-60';

export default function AppLauncherPage() {
  const [team, setTeam] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [fatal, setFatal] = useState('');
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async (slug: string) => {
    try {
      const res = await fetch(`/api/access/launcher?team=${encodeURIComponent(slug)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'This app launcher was not found.');
      setData(json.data);
    } catch (e) {
      setFatal(e instanceof Error ? e.message : 'This app launcher was not found.');
    }
  }, []);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('team') || '';
    setTeam(slug);
    void load(slug);
  }, [load]);

  const post = async (action: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/access/launcher', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ team, action, email, code }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error?.message || 'Sign-in failed.');
      if (json.data.sent) setSent(true);
      if (json.data.done) {
        setSent(false);
        setCode('');
        await load(team);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    }
    setBusy(false);
  };

  const accent = data?.brand.color ? { backgroundColor: data.brand.color, color: '#fff' } : undefined;
  const logo = data?.brand.logo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={data.brand.logo} alt="" className="h-8 max-w-[140px] object-contain" referrerPolicy="no-referrer" />
    : <ShieldCheck className="h-7 w-7 text-sky-400" style={data?.brand.color ? { color: data.brand.color } : undefined} aria-hidden />;

  if (fatal || !data) {
    return <main className="grid min-h-screen place-items-center bg-[#0b0d12] p-4 text-sm text-slate-200">{fatal || <Loader2 className="h-5 w-5 animate-spin" />}</main>;
  }

  if (!data.email) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#0b0d12] p-4 text-slate-200">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-[#12151d] p-6">
          {logo}
          <h1 className="text-xl font-semibold text-white">{data.team || 'Your apps'}</h1>
          {data.brand.message ? <p className="text-xs text-slate-400">{data.brand.message}</p> : null}
          {!data.anchor ? <p className="text-sm">No applications are available yet.</p> : (
            <>
              <a className="block rounded-lg border border-white/15 px-4 py-2.5 text-center text-sm text-white hover:bg-white/5" href={`/access-login?app=${data.anchor}&launcher=1`}>Sign in with single sign-on or your account</a>
              {data.otp ? (
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void post(sent ? 'verify_code' : 'send_code'); }}>
                  <input className={input} type="email" required aria-label="Email" placeholder="you@company.com" autoComplete="email" value={email} readOnly={sent} onChange={(e) => setEmail(e.target.value)} />
                  {sent ? <input className={`${input} text-center font-mono tracking-[0.4em]`} aria-label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /> : null}
                  {sent ? <p className="text-xs text-slate-400">If this address has access, a 6-digit code is on its way.</p> : null}
                  <button type="submit" className={primary} style={accent} disabled={busy}>{sent ? 'Sign in' : 'Send email code'}</button>
                </form>
              ) : null}
            </>
          )}
          {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
        </div>
      </main>
    );
  }

  const shown = data.apps.filter((a) => `${a.name} ${a.description} ${a.category}`.toLowerCase().includes(q.toLowerCase()));
  const categories = Array.from(new Set(shown.map((a) => a.category || 'Applications')));

  return (
    <main className="min-h-screen bg-[#0b0d12] text-slate-200">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">{logo}<h1 className="font-semibold text-white">{data.team || 'Your apps'}</h1></div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="hidden sm:inline">{data.email}</span>
            <button type="button" className="flex items-center gap-1 hover:text-white" onClick={() => void post('logout')}><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <label className="relative block max-w-md">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" aria-hidden />
          <input className={`${input} pl-9`} aria-label="Search apps" placeholder="Search apps" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {!shown.length ? <p className="text-sm text-slate-400">{data.apps.length ? 'No apps match your search.' : 'No applications are available to your account right now.'}</p> : null}
        {categories.map((cat) => (
          <section key={cat}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{cat}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.filter((a) => (a.category || 'Applications') === cat).map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="flex gap-3 rounded-xl border border-white/10 bg-[#12151d] p-4 hover:border-sky-400/60">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-300"><AppWindow className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-white">{a.name}</span>
                    <span className="block text-xs text-slate-400">{a.description || a.kind.toUpperCase()}</span>
                    {a.approval ? <span className="mt-1 inline-block rounded bg-amber-400/15 px-1.5 py-0.5 text-[11px] text-amber-300">Approval required</span> : null}
                  </span>
                </a>
              ))}
            </div>
          </section>
        ))}
        {data.brand.support ? <a className="text-xs text-slate-400 underline" href={data.brand.support} target="_blank" rel="noreferrer">Need help?</a> : null}
      </div>
    </main>
  );
}
