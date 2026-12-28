'use client';

import { useState } from 'react';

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
  nameservers?: string[];
};

export function RdapLookup() {
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RdapResult | null>(null);

  const lookup = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/domains/rdap/?domain=${encodeURIComponent(domain.trim())}`);
      const body = (await res.json().catch(() => ({}))) as RdapResult;
      setResult(body);
    } catch {
      setResult({ error: 'Registry RDAP did not answer.' });
    }
    setBusy(false);
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="rounded-2xl border border-hairline bg-ink p-5 space-y-3">
        <h2 className="text-lg font-medium text-text-primary-v4">Public registry RDAP</h2>
        <p className="text-sm text-text-secondary-v4">
          This lookup reads the public registry RDAP record. VaultHost is a NameSilo reseller, not the registrar of record,
          and this page does not publish registrant name, street, email, or phone.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="example.com"
            className="flex-1 rounded-btn bg-ink-surface border border-hairline px-3 py-2 text-sm"
          />
          <button type="button" onClick={() => void lookup()} disabled={busy || !domain.trim()} className="v4-btn-primary text-xs px-4 py-2 rounded-btn disabled:opacity-50">
            {busy ? 'Looking up' : 'Look up RDAP'}
          </button>
        </div>
        {result ? (
          <div className="text-sm text-text-secondary-v4 space-y-1">
            {result.error || result.message ? <p>{result.error || result.message}</p> : null}
            {result.found ? (
              <>
                <p>Domain: {result.domain}</p>
                <p>Registrar: {result.registrar || 'Not published'}</p>
                <p>Registered: {result.registered || 'Not published'}</p>
                <p>Expires: {result.expires || 'Not published'}</p>
                <p>Status: {result.status?.length ? result.status.join(', ') : 'Not published'}</p>
                <p>Nameservers: {result.nameservers?.length ? result.nameservers.join(', ') : 'Not published'}</p>
                <p>{result.note}</p>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
