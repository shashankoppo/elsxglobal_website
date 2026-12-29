'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleHelp, Loader2, Search, XCircle } from 'lucide-react';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { domainCheckoutHref, expandDomainSearch, listDomainTlds } from '@/lib/domains/catalog';
import { formatPaise } from '@/lib/i18n/format';

type Status = 'available' | 'taken' | 'premium' | 'invalid' | 'unregistered' | 'registered' | 'unknown';

type Result = { domain: string; tld: string; planId: string; pricePaise: number; status: Status };

const STATUS: Record<Status, { label: string; tone: 'good' | 'bad' | 'neutral'; buy: boolean }> = {
  available: { label: 'Available', tone: 'good', buy: true },
  unregistered: { label: 'Likely available', tone: 'good', buy: true },
  unknown: { label: 'Availability unconfirmed', tone: 'neutral', buy: true },
  taken: { label: 'Taken', tone: 'bad', buy: false },
  registered: { label: 'Registered', tone: 'bad', buy: false },
  premium: { label: 'Premium name', tone: 'neutral', buy: false },
  invalid: { label: 'Not registrable', tone: 'bad', buy: false },
};

type SearchBody = { error?: string; results?: Result[]; source?: 'registrar' | 'registry' };
const pendingSearches = new Map<string, Promise<{ ok: boolean; body: SearchBody }>>();

function fetchSearch(params: string) {
  let pending = pendingSearches.get(params);
  if (!pending) {
    pending = fetch(`/api/domains/search/?${params}`, { cache: 'no-store' })
      .then(async (res) => ({ ok: res.ok, body: (await res.json().catch(() => ({}))) as SearchBody }))
      .finally(() => pendingSearches.delete(params));
    pendingSearches.set(params, pending);
  }
  return pending;
}

const YEARS = Array.from({ length: 10 }, (_, i) => i + 1);

function StatusBadge({ status }: { status: Status }) {
  const meta = STATUS[status];
  const Icon = meta.tone === 'good' ? CheckCircle2 : meta.tone === 'bad' ? XCircle : CircleHelp;
  const color = meta.tone === 'good' ? 'text-emerald-500' : meta.tone === 'bad' ? 'text-text-muted-v4' : 'text-amber-500';
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${color}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {meta.label}
    </span>
  );
}

function Action({ row, years }: { row: Result; years: number }) {
  if (STATUS[row.status].buy) {
    return (
      <Link href={domainCheckoutHref(row.planId, row.domain, years)} className="v4-btn-primary inline-flex items-center justify-center rounded-btn px-4 py-2 text-sm font-medium whitespace-nowrap">
        Register
      </Link>
    );
  }
  if (row.status === 'taken' || row.status === 'registered') {
    return (
      <div className="flex gap-2">
        <Link href={`/vaulthost/domains/whois/?domain=${encodeURIComponent(row.domain)}`} className="v4-btn-secondary rounded-btn px-3 py-2 text-xs">WHOIS</Link>
        <Link href={`/vaulthost/domains/transfer/?domain=${encodeURIComponent(row.domain)}`} className="v4-btn-secondary rounded-btn px-3 py-2 text-xs">Transfer</Link>
      </div>
    );
  }
  if (row.status === 'premium') {
    return <Link href="/contact/" className="v4-btn-secondary rounded-btn px-3 py-2 text-xs">Ask sales</Link>;
  }
  return null;
}

export function DomainSearch({ preferredTld, autoFocus = false }: { preferredTld?: string; autoFocus?: boolean }) {
  const catalog = useMemo(() => listDomainTlds(), []);
  const [query, setQuery] = useState('');
  const [bulk, setBulk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [source, setSource] = useState<'registrar' | 'registry' | null>(null);
  const [years, setYears] = useState(1);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [sort, setSort] = useState<'relevance' | 'price'>('relevance');
  const requestId = useRef(0);

  const search = useCallback(async (value: string) => {
    const q = value.trim();
    if (!q) return;
    if (expandDomainSearch(q, catalog, preferredTld).length === 0) {
      setError('Use letters, numbers, and hyphens for your domain name.');
      setResults([]);
      return;
    }
    const id = ++requestId.current;
    setBusy(true);
    setError('');
    const params = new URLSearchParams({ q });
    if (preferredTld) params.set('tld', preferredTld);
    try {
      const res = await fetchSearch(params.toString());
      const body = res.body;
      if (id !== requestId.current) return;
      if (!res.ok || !Array.isArray(body.results)) {
        setError(body.error || 'Search is unavailable right now. Try again shortly.');
        setResults([]);
      } else {
        setResults(body.results);
        setSource(body.source || null);
        const next = new URL(window.location.href);
        next.searchParams.set('q', q);
        window.history.replaceState(window.history.state, '', next.toString());
      }
    } catch {
      if (id === requestId.current) setError('Search is unavailable right now. Try again shortly.');
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, [catalog, preferredTld]);

  useEffect(() => {
    const start = (value: string) => {
      setQuery(value);
      setBulk(/[\s,]/.test(value.trim()));
      void search(value);
    };
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) start(initial);
    const onExternal = (event: Event) => start(String((event as CustomEvent<string>).detail || ''));
    window.addEventListener('vaulthost:domain-search', onExternal);
    return () => window.removeEventListener('vaulthost:domain-search', onExternal);
  }, [search]);

  const [primary, ...rest] = results;
  const others = rest
    .filter((row) => !onlyOpen || STATUS[row.status].buy)
    .sort((a, b) => (sort === 'price' ? a.pricePaise - b.pricePaise : 0));

  return (
    <div className="w-full text-left">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void search(query);
        }}
        className="rounded-2xl border border-hairline bg-ink-surface p-2 shadow-xl flex flex-col sm:flex-row gap-2"
      >
        <label htmlFor="domain-search" className="sr-only">Domain name</label>
        {bulk ? (
          <textarea
            id="domain-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            rows={4}
            placeholder={'mybrand.com\nmybrand.in\nmybrand.io'}
            className="flex-1 rounded-xl bg-transparent px-4 py-3 text-base text-text-primary-v4 outline-none"
          />
        ) : (
          <div className="flex flex-1 items-center gap-3 px-3">
            <Search className="h-5 w-5 text-text-muted-v4 shrink-0" aria-hidden />
            <input
              id="domain-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoFocus={autoFocus}
              autoComplete="off"
              spellCheck={false}
              placeholder={preferredTld ? `yourbrand${preferredTld}` : 'Find your domain name'}
              className="w-full bg-transparent py-3 text-base sm:text-lg text-text-primary-v4 outline-none"
            />
          </div>
        )}
        <button type="submit" disabled={busy || !query.trim()} className="v4-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3 text-base font-semibold disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {busy ? 'Searching' : 'Search'}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted-v4">
        <span>Search one name across {catalog.length} extensions, or paste up to 20 names.</span>
        <button type="button" onClick={() => setBulk((value) => !value)} className="text-signal hover:underline">
          {bulk ? 'Single search' : 'Bulk search'}
        </button>
      </div>

      <div aria-live="polite">
        {error ? <p role="alert" className="mt-4 rounded-xl border border-hairline bg-ink-surface px-4 py-3 text-sm text-text-primary-v4">{error}</p> : null}
        {busy && results.length === 0 ? (
          <div className="mt-6 space-y-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 rounded-xl bg-ink-surface-2 animate-pulse" />)}
          </div>
        ) : null}

        {primary ? (
          <div className={`mt-6 space-y-4 ${busy ? 'opacity-60' : ''}`}>
            <div className="rounded-2xl border border-signal/40 bg-ink-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
              <div className="min-w-0">
                <StatusBadge status={primary.status} />
                <p className="mt-1 text-2xl sm:text-3xl font-semibold text-text-primary-v4 break-all">{primary.domain}</p>
                {primary.status === 'premium' ? (
                  <p className="mt-1 text-sm text-text-secondary-v4">Premium names are quoted separately by our team.</p>
                ) : null}
              </div>
              <div className="flex items-center gap-4">
                {STATUS[primary.status].buy ? (
                  <div className="text-right">
                    <p className="text-xl font-semibold text-text-primary-v4">{formatPaise(primary.pricePaise * years)}</p>
                    <p className="text-xs text-text-muted-v4">for {years} {years === 1 ? 'year' : 'years'}</p>
                  </div>
                ) : null}
                <Action row={primary} years={years} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary-v4">
              <label className="flex items-center gap-2">
                Term
                <select value={years} onChange={(event) => setYears(Number(event.target.value))} className="rounded-btn border border-hairline bg-ink-surface px-2 py-1.5 text-text-primary-v4">
                  {YEARS.map((y) => <option key={y} value={y}>{y} {y === 1 ? 'year' : 'years'}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Sort
                <select value={sort} onChange={(event) => setSort(event.target.value as 'relevance' | 'price')} className="rounded-btn border border-hairline bg-ink-surface px-2 py-1.5 text-text-primary-v4">
                  <option value="relevance">Relevance</option>
                  <option value="price">Lowest price</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={onlyOpen} onChange={(event) => setOnlyOpen(event.target.checked)} />
                Hide taken names
              </label>
              {results.some((row) => row.status === 'unknown') ? (
                <button type="button" disabled={busy} onClick={() => void search(query)} className="text-signal hover:underline disabled:opacity-50">Recheck availability</button>
              ) : null}
            </div>

            {others.length ? (
              <ul className="rounded-2xl border border-hairline bg-ink-surface divide-y divide-hairline overflow-hidden">
                {others.map((row) => (
                  <li key={row.domain} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-3.5">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text-primary-v4 break-all">{row.domain}</p>
                      <StatusBadge status={row.status} />
                    </div>
                    {STATUS[row.status].buy ? (
                      <p className="text-sm font-semibold text-text-primary-v4 sm:w-28 sm:text-right">{formatPaise(row.pricePaise * years)}</p>
                    ) : null}
                    <div className="sm:w-40 flex sm:justify-end"><Action row={row} years={years} /></div>
                  </li>
                ))}
              </ul>
            ) : null}

            <p className="text-xs text-text-muted-v4">
              {source === 'registry'
                ? 'Results come from public registry records. Final availability is confirmed when your order is processed. '
                : 'Availability is checked with our registrar partner. '}
              {CATALOG_TAX_CARD_NOTE}.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
