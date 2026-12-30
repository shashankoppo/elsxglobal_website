'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Search } from 'lucide-react';
import { useRegistrarLive } from '@/components/domains/use-domain-pricing';
import { cleanDomainInput, daysUntil, domainCheckoutHref, tldForDomain } from '@/lib/domains/catalog';

type RdapResult = {
  found?: boolean;
  domain?: string;
  note?: string;
  message?: string;
  error?: string;
  status?: string[];
  registrar?: string | null;
  registered?: string | null;
  expires?: string | null;
  updated?: string | null;
  dnssec?: boolean | null;
  nameservers?: string[];
};

function formatDate(value?: string | null) {
  if (!value) return 'Not published';
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? value : at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function RdapLookup() {
  const registrar = useRegistrarLive();
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RdapResult | null>(null);

  const lookup = useCallback(async (value: string) => {
    const name = cleanDomainInput(value);
    if (!name) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/domains/rdap/?domain=${encodeURIComponent(name)}`);
      const body = (await res.json().catch(() => ({}))) as RdapResult;
      setResult(body.error || body.domain ? body : { error: 'The registry did not answer. Try again shortly.' });
    } catch {
      setResult({ error: 'The registry did not answer. Try again shortly.' });
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('domain');
    if (initial) {
      setDomain(initial);
      void lookup(initial);
    }
  }, [lookup]);

  const tld = result?.domain ? tldForDomain(result.domain) : undefined;
  const remaining = daysUntil(result?.expires);

  return (
    <div className="space-y-5">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void lookup(domain);
        }}
        className="vh-card vh-card-featured rounded-2xl border border-hairline bg-ink-surface p-2 shadow-xl flex flex-col sm:flex-row gap-2"
      >
        <label htmlFor="whois-domain" className="sr-only">Domain name</label>
        <div className="flex flex-1 items-center gap-3 px-3">
          <Search className="h-5 w-5 text-text-muted-v4" aria-hidden />
          <input id="whois-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" autoComplete="off" spellCheck={false} className="w-full bg-transparent py-3 text-base text-text-primary-v4 outline-none" />
        </div>
        <button type="submit" disabled={busy || !domain.trim()} className="v4-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 font-medium disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {busy ? 'Looking up' : 'Look up'}
        </button>
      </form>

      <div aria-live="polite">
        {result?.error ? <p role="alert" className="rounded-xl border border-hairline bg-ink-surface p-4 text-sm text-text-primary-v4">{result.error}</p> : null}
        {result && result.found === false ? (
          <div className="rounded-2xl border border-signal/40 bg-ink-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xl font-semibold text-text-primary-v4 break-all">{result.domain}</p>
              <p className="mt-1 text-sm text-text-secondary-v4">The registry has no registration record for this name.</p>
            </div>
            {tld && result.domain && registrar.live ? (
              <Link href={domainCheckoutHref(tld.planId, result.domain)} className="v4-btn-primary px-5 py-2.5 text-sm text-center">Register this domain</Link>
            ) : tld && result.domain ? (
              <p className="text-sm text-text-secondary-v4">{registrar.message || 'Registration is paused until the registrar connector is live.'}</p>
            ) : null}
          </div>
        ) : null}
        {result?.found ? (
          <div className="vh-card rounded-2xl border border-hairline bg-ink-surface overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-hairline p-5">
              <div>
                <p className="text-xs uppercase tracking-wider text-text-muted-v4">Registered domain</p>
                <h2 className="text-2xl font-semibold text-text-primary-v4 break-all">{result.domain}</h2>
              </div>
              {tld ? (
                <Link href={`/vaulthost/domains/transfer/?domain=${encodeURIComponent(result.domain || '')}`} className="v4-btn-secondary px-4 py-2 text-sm text-center">Transfer to VaultHost</Link>
              ) : null}
            </div>
            <dl className="grid sm:grid-cols-2 gap-px bg-hairline">
              {[
                ['Registrar', result.registrar || 'Not published'],
                ['Registered', formatDate(result.registered)],
                ['Expires', `${formatDate(result.expires)}${remaining != null && remaining >= 0 ? ` (${remaining} days left)` : ''}`],
                ['Last updated', formatDate(result.updated)],
                ['DNSSEC', result.dnssec == null ? 'Not published' : result.dnssec ? 'Signed' : 'Unsigned'],
                ['Nameservers', result.nameservers?.length ? result.nameservers.map((ns) => ns.toLowerCase()).join(', ') : 'Not published'],
              ].map(([label, value]) => (
                <div key={label} className="bg-ink-surface p-5">
                  <dt className="text-xs text-text-muted-v4">{label}</dt>
                  <dd className="mt-1 text-sm text-text-primary-v4 break-words">{value}</dd>
                </div>
              ))}
            </dl>
            {result.status?.length ? (
              <div className="border-t border-hairline p-5">
                <p className="text-xs text-text-muted-v4">Status</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.status.map((status) => (
                    <span key={status} className="rounded-full border border-hairline px-3 py-1 text-xs text-text-secondary-v4">{status}</span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <p className="text-xs text-text-muted-v4">Results come from public registry RDAP records. Registrant contact details are not shown.</p>
    </div>
  );
}
