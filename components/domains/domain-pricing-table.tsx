'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Search } from 'lucide-react';
import { useDomainPricing, useRegistrarLive } from '@/components/domains/use-domain-pricing';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { domainCheckoutHref, type DomainCategory } from '@/lib/domains/catalog';
import { ownershipCost, quoteDomain, type DomainOperationKind, type DomainRate } from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

const CATEGORIES: Array<'All' | DomainCategory> = ['All', 'Popular', 'India', 'Technology', 'Business', 'Community'];
type SortKey = 'featured' | 'tld' | 'register' | 'renew' | 'transfer' | 'total';

const field = 'rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-sm text-text-primary-v4';

export function DomainPricingTable({ calculator = false }: { calculator?: boolean }) {
  const book = useDomainPricing();
  const registrar = useRegistrarLive();
  const [category, setCategory] = useState<'All' | DomainCategory>('All');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<SortKey>('featured');
  const [horizon, setHorizon] = useState(3);
  const [maxPrice, setMaxPrice] = useState(0);

  const rates = useMemo(() => book.rates.filter((row) => row.enabled), [book]);
  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase().replace(/^\./, '');
    const value = (row: DomainRate) =>
      sort === 'register' ? row.registerPaise : sort === 'renew' ? row.renewPaise : sort === 'transfer' ? row.transferPaise : ownershipCost(row, horizon);
    return rates
      .filter((row) => {
        if (category === 'Popular' && !row.popular) return false;
        if (category !== 'All' && category !== 'Popular' && row.category !== category) return false;
        if (maxPrice && row.registerPaise > maxPrice) return false;
        return !needle || row.tld.includes(needle);
      })
      .sort((a, b) => (sort === 'featured' ? Number(b.popular) - Number(a.popular) : sort === 'tld' ? a.tld.localeCompare(b.tld) : value(a) - value(b)));
  }, [rates, category, filter, sort, horizon, maxPrice]);

  const exportCsv = () => {
    const lines = [
      ['Extension', 'Category', 'Register INR', 'Renew INR', 'Transfer INR', 'Min years', 'Max years'],
      ...visible.map((r) => [r.tld, r.category, r.registerPaise / 100, r.renewPaise / 100, r.transferPaise / 100, r.minYears, r.maxYears]),
    ].map((line) => line.join(','));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vaulthost-domain-pricing.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const head = (key: SortKey, label: string) => (
    <th scope="col" className="px-4 py-3 text-left font-medium whitespace-nowrap" aria-sort={sort === key ? 'ascending' : 'none'}>
      <button type="button" onClick={() => setSort(key)} className={sort === key ? 'text-signal' : 'hover:text-text-primary-v4'}>{label}{sort === key ? ' ↑' : ''}</button>
    </th>
  );

  return (
    <div className="space-y-5">
      {book.account.discountBps > 0 ? (
        <p className="rounded-xl border border-signal/40 bg-signal/10 px-4 py-3 text-sm text-text-primary-v4">
          Your account has {book.account.label || 'custom'} pricing: {book.account.discountBps / 100}% off is applied at checkout.
        </p>
      ) : null}
      {calculator ? <DomainCalculator /> : null}

      <div className="flex flex-wrap gap-2">
        <label className="relative flex-1 min-w-[180px]">
          <span className="sr-only">Filter extensions</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted-v4" aria-hidden />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter extensions" className={`${field} w-full pl-9`} />
        </label>
        <select aria-label="Sort extensions" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={field}>
          <option value="featured">Featured</option>
          <option value="register">Lowest registration</option>
          <option value="renew">Lowest renewal</option>
          <option value="transfer">Lowest transfer</option>
          <option value="total">Lowest total cost</option>
          <option value="tld">A to Z</option>
        </select>
        <select aria-label="Maximum registration price" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className={field}>
          <option value={0}>Any price</option>
          {[100000, 200000, 400000].map((p) => <option key={p} value={p}>Up to {formatPaise(p)}</option>)}
        </select>
        <select aria-label="Total cost period" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className={field}>
          {[2, 3, 5, 10].map((y) => <option key={y} value={y}>{y}-year total</option>)}
        </select>
        <button type="button" onClick={exportCsv} className="v4-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-sm"><Download className="h-4 w-4" aria-hidden /> CSV</button>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Extension categories">
        {CATEGORIES.map((item) => (
          <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className={`rounded-full px-4 py-1.5 text-sm border ${category === item ? 'border-signal bg-signal/10 text-text-primary-v4' : 'border-hairline text-text-secondary-v4 hover:text-text-primary-v4'}`}>
            {item}
          </button>
        ))}
      </div>

      <div className="vh-card overflow-x-auto rounded-2xl border border-hairline bg-ink-surface">
        <table className="w-full text-sm">
          <thead className="border-b border-hairline text-xs text-text-muted-v4">
            <tr>
              {head('tld', 'Extension')}
              {head('register', 'Register')}
              {head('renew', 'Renew / yr')}
              {head('transfer', 'Transfer')}
              {head('total', `${horizon}-year total`)}
              <th scope="col" className="px-4 py-3 text-left font-medium">Term</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {visible.map((row) => (
              <tr key={row.planId} className="hover:bg-ink-surface-2/50">
                <td className="px-4 py-3">
                  <Link href={`/vaulthost/domains/${row.slug}/`} className="text-base font-semibold text-text-primary-v4 hover:text-signal">{row.tld}</Link>
                  {row.popular ? <span className="ml-2 rounded-full bg-signal/15 px-2 py-0.5 text-[11px] text-signal">Popular</span> : null}
                  <span className="block text-xs text-text-muted-v4">{row.note || row.category}</span>
                </td>
                <td className="px-4 py-3 font-semibold text-text-primary-v4 whitespace-nowrap">
                  {formatPaise(row.registerPaise)}
                  {row.promoEndsAt ? <span className="ml-2 text-xs font-normal line-through text-text-muted-v4">{formatPaise(row.listRegisterPaise)}</span> : null}
                </td>
                <td className="px-4 py-3 text-text-secondary-v4 whitespace-nowrap">{formatPaise(row.renewPaise)}</td>
                <td className="px-4 py-3 text-text-secondary-v4 whitespace-nowrap">{formatPaise(row.transferPaise)}</td>
                <td className="px-4 py-3 text-text-secondary-v4 whitespace-nowrap">{formatPaise(ownershipCost(row, horizon))}</td>
                <td className="px-4 py-3 text-xs text-text-muted-v4 whitespace-nowrap">{row.minYears}–{row.maxYears} yrs</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link href={`/vaulthost/domains/${row.slug}/`} className="text-signal hover:underline">Search</Link>
                  {registrar.live ? (
                    <Link href={domainCheckoutHref(row.planId, undefined, row.minYears)} className="ml-4 text-text-secondary-v4 hover:text-text-primary-v4">Buy</Link>
                  ) : null}
                </td>
              </tr>
            ))}
            {visible.length === 0 ? <tr><td colSpan={7} className="px-4 py-8 text-center text-text-secondary-v4">No extensions match that filter.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-text-muted-v4">
        Register is the first-year price. Additional years and renewals use the renewal price. Transfer includes one year. {CATALOG_TAX_CARD_NOTE}.
        {registrar.live ? '' : ` ${registrar.message || 'Registration is paused until the registrar connector is live.'}`}
      </p>
      {book.termTiers.length || book.volumeTiers.length ? (
        <div className="flex flex-wrap gap-2 text-xs text-text-secondary-v4">
          {book.termTiers.map((t) => <span key={`t${t.min}`} className="rounded-full border border-hairline px-3 py-1">{t.bps / 100}% off {t.min}+ year terms</span>)}
          {book.volumeTiers.map((t) => <span key={`v${t.min}`} className="rounded-full border border-hairline px-3 py-1">{t.bps / 100}% off with {t.min}+ domains</span>)}
        </div>
      ) : null}
    </div>
  );
}

export function DomainCalculator({ planId }: { planId?: string }) {
  const book = useDomainPricing();
  const rates = book.rates.filter((row) => row.enabled || row.planId === planId);
  const [selected, setSelected] = useState(planId || rates[0]?.planId || '');
  const [kind, setKind] = useState<DomainOperationKind>('register');
  const [years, setYears] = useState(1);
  const [count, setCount] = useState(1);
  const quote = quoteDomain(book, selected, kind, years);
  if (!quote) return null;
  const rate = book.rates.find((row) => row.planId === selected)!;

  return (
    <div className="vh-card rounded-2xl border border-hairline bg-ink-surface p-5 sm:p-6 grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <h3 className="font-medium text-text-primary-v4">Cost calculator</h3>
        <div className="grid grid-cols-2 gap-3">
          {planId ? null : (
            <label className="text-xs text-text-muted-v4">Extension
              <select value={selected} onChange={(e) => setSelected(e.target.value)} className={`${field} mt-1 w-full bg-ink`}>
                {rates.map((r) => <option key={r.planId} value={r.planId}>{r.tld}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs text-text-muted-v4">Action
            <select value={kind} onChange={(e) => setKind(e.target.value as DomainOperationKind)} className={`${field} mt-1 w-full bg-ink`}>
              <option value="register">Register</option>
              <option value="renew">Renew</option>
              <option value="transfer">Transfer</option>
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">Years
            <select value={quote.years} disabled={kind === 'transfer'} onChange={(e) => setYears(Number(e.target.value))} className={`${field} mt-1 w-full bg-ink`}>
              {kind === 'transfer' ? <option value={1}>1</option> : Array.from({ length: rate.maxYears - rate.minYears + 1 }, (_, i) => rate.minYears + i).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label className="text-xs text-text-muted-v4">Domains
            <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.min(100, Math.max(1, Math.trunc(Number(e.target.value)) || 1)))} className={`${field} mt-1 w-full bg-ink`} />
          </label>
        </div>
      </div>
      <div className="rounded-xl border border-hairline bg-ink p-4 text-sm" aria-live="polite">
        <dl className="space-y-2">
          {quote.lines.map((line) => (
            <div key={line.label} className="flex justify-between gap-3 text-text-secondary-v4"><dt>{line.label}</dt><dd>{formatPaise(line.paise * count)}</dd></div>
          ))}
          {quote.discountPaise > 0 ? (
            <div className="flex justify-between gap-3 text-emerald-500"><dt>{quote.discountReasons.join(', ')}</dt><dd>−{formatPaise(quote.discountPaise * count)}</dd></div>
          ) : null}
          <div className="flex justify-between gap-3 border-t border-hairline pt-2 text-base font-semibold text-text-primary-v4"><dt>Total</dt><dd>{formatPaise(quote.totalPaise * count)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-text-muted-v4">Then {formatPaise(quote.nextRenewalPaise * count)} per year to renew. {CATALOG_TAX_CARD_NOTE}.</p>
      </div>
    </div>
  );
}
