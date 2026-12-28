'use client';

import { useState } from 'react';
import Link from 'next/link';

type SearchResult = {
  live?: boolean;
  domain?: string;
  available?: boolean;
  premium?: boolean;
  message?: string;
  error?: string;
};

export function DomainSearch() {
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);

  const check = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/domains/availability/?domain=${encodeURIComponent(domain.trim())}`);
      const body = (await res.json().catch(() => ({}))) as SearchResult;
      setResult(body);
    } catch {
      setResult({ error: 'Availability could not be checked.' });
    }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-hairline bg-ink p-5 space-y-3">
      <h2 className="text-lg font-medium text-text-primary-v4">Check a name</h2>
      <p className="text-sm text-text-secondary-v4">
        When NameSilo purchasing is enabled and the API key answers, this check asks the registrar.
        If the registrar is not live, the result stays unconfirmed until fulfillment.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="example.com"
          className="flex-1 rounded-btn bg-ink-surface border border-hairline px-3 py-2 text-sm"
        />
        <button type="button" onClick={() => void check()} disabled={busy || !domain.trim()} className="v4-btn-primary text-xs px-4 py-2 rounded-btn disabled:opacity-50">
          {busy ? 'Checking' : 'Check availability'}
        </button>
      </div>
      {result ? (
        <p className="text-sm text-text-secondary-v4">
          {result.error
            || result.message
            || (result.available
              ? `${result.domain} is available to register at the catalog price.`
              : result.premium
                ? `${result.domain} is a premium name and is not sold at the catalog price.`
                : `${result.domain} is not available to register.`)}
          {result.available && result.domain ? (
            <>
              {' '}
              <Link href={`/vaulthost/checkout/?plan=domain-${result.domain.split('.').slice(1).join('')}&billing=annual&domain=${encodeURIComponent(result.domain)}`} className="text-signal">
                Open checkout
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
