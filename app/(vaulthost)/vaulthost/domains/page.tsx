'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowLeftRight, CalendarClock, Globe, KeyRound, Lock, Network, Search, ShieldCheck } from 'lucide-react';
import { DomainNav } from '@/components/domains/domain-nav';
import { DomainSearch } from '@/components/domains/domain-search';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { domainCheckoutHref, listDomainTlds, type DomainCategory } from '@/lib/domains/catalog';
import { formatPaise } from '@/lib/i18n/format';
import { getPlan } from '@/lib/platform/plan-registry';

const TLDS = listDomainTlds();
const DNS_STARTER = getPlan('dns-starter');
const CATEGORIES: Array<'All' | DomainCategory> = ['All', 'Popular', 'India', 'Technology', 'Business', 'Community'];

const FEATURES = [
  { icon: Lock, title: 'Transfer lock', body: 'Lock your domain from the manager to block unwanted transfers, and unlock it when you are ready to move.' },
  { icon: ShieldCheck, title: 'WHOIS privacy', body: 'Turn privacy on or off for extensions where our registrar partner supports it.' },
  { icon: Network, title: 'DNS records', body: 'Add and edit A, AAAA, CNAME, MX, TXT, SRV, and CAA records for domains using the default nameservers.' },
  { icon: Globe, title: 'Custom nameservers', body: 'Point your domain at any DNS provider. Public resolution follows registrar nameserver delegation.' },
  { icon: CalendarClock, title: 'Renewals', body: 'See days remaining, get renewal reminders, and renew for 1 to 10 years from your dashboard.' },
  { icon: KeyRound, title: 'Transfer out', body: 'Unlock your domain and request the transfer code by email whenever you need it.' },
];

const STEPS = [
  { title: 'Search', body: 'Enter a name and compare every extension we sell.' },
  { title: 'Choose a term', body: 'Register for 1 to 10 years at the yearly price.' },
  { title: 'Pay securely', body: 'Checkout runs through Razorpay in INR.' },
  { title: 'Manage', body: 'Your domain appears in the portal once registration is confirmed.' },
];

const FAQS = [
  { q: 'Who registers my domain?', a: 'VaultHost is a NameSilo reseller. Orders are registered through NameSilo, and our team completes any order that needs manual handling.' },
  { q: 'How long can I register a domain for?', a: 'You can choose 1 to 10 years at checkout. The total is the yearly price multiplied by the number of years.' },
  { q: 'Does my domain renew automatically?', a: 'Renewals are paid through checkout. We send reminders before expiry, and you can renew from the domain manager.' },
  { q: 'Is WHOIS privacy included?', a: 'Privacy is available on extensions where the registrar supports it. You can manage it from your dashboard.' },
  { q: 'Can I use my own DNS?', a: 'Yes. Edit records on the default nameservers, switch to custom nameservers, or add a VaultDNS plan.' },
  { q: 'Can I buy a premium domain?', a: 'Premium names are not sold at the listed price. Contact our team for a quote.' },
];

export default function VaultDomainsPage() {
  const [category, setCategory] = useState<'All' | DomainCategory>('All');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<'featured' | 'price' | 'name'>('featured');

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase().replace(/^\./, '');
    return TLDS.filter((row) => {
      if (category === 'Popular' && !row.popular) return false;
      if (category !== 'All' && category !== 'Popular' && row.category !== category) return false;
      return !needle || row.tld.includes(needle);
    }).sort((a, b) => (sort === 'price' ? a.pricePaise - b.pricePaise : sort === 'name' ? a.tld.localeCompare(b.tld) : 0));
  }, [category, filter, sort]);

  const featured = TLDS.filter((row) => row.popular).concat(TLDS.filter((row) => !row.popular)).slice(0, 6);

  return (
    <div className="v4-page bg-ink min-h-screen">
      <DomainNav active="search" />

      <section className="relative overflow-hidden border-b border-hairline">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-80 max-w-3xl rounded-full bg-signal/20 blur-3xl" />
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="text-center">
            <p className="text-sm font-medium text-signal">VaultHost Domains</p>
            <h1 className="mt-3 v4-display text-4xl sm:text-5xl lg:text-6xl text-text-primary-v4 leading-[1.1]">Find the name for your next idea</h1>
            <p className="mt-4 text-base sm:text-lg text-text-secondary-v4 max-w-2xl mx-auto">
              Search, register, and manage your domains alongside your hosting, email, and DNS.
            </p>
          </div>
          <div className="mt-8">
            <DomainSearch />
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {featured.map((row) => (
              <Link key={row.planId} href={`/vaulthost/domains/${row.slug}/`} className="rounded-full border border-hairline bg-ink-surface px-4 py-2 text-sm text-text-primary-v4 hover:border-signal transition-colors">
                <span className="font-semibold">{row.tld}</span>
                <span className="ml-2 text-text-muted-v4">{formatPaise(row.pricePaise)}/yr</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-24">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="v4-display text-3xl sm:text-4xl text-text-primary-v4">Domain pricing</h2>
            <p className="mt-2 text-text-secondary-v4">Yearly registration prices. {CATALOG_TAX_CARD_NOTE}.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative">
              <span className="sr-only">Filter extensions</span>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted-v4" aria-hidden />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter extensions" className="rounded-btn border border-hairline bg-ink-surface pl-9 pr-3 py-2 text-sm text-text-primary-v4" />
            </label>
            <select aria-label="Sort extensions" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-btn border border-hairline bg-ink-surface px-3 py-2 text-sm text-text-primary-v4">
              <option value="featured">Featured</option>
              <option value="price">Lowest price</option>
              <option value="name">A to Z</option>
            </select>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Extension categories">
          {CATEGORIES.map((item) => (
            <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className={`rounded-full px-4 py-1.5 text-sm border ${category === item ? 'border-signal bg-signal/10 text-text-primary-v4' : 'border-hairline text-text-secondary-v4 hover:text-text-primary-v4'}`}>
              {item}
            </button>
          ))}
        </div>
        {visible.length ? (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {visible.map((row) => (
              <div key={row.planId} className="rounded-2xl border border-hairline bg-ink-surface p-5 flex flex-col hover:border-signal/60 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/vaulthost/domains/${row.slug}/`} className="text-2xl font-semibold text-text-primary-v4 hover:text-signal">{row.tld}</Link>
                  {row.popular ? <span className="rounded-full bg-signal/15 px-2 py-0.5 text-[11px] font-medium text-signal">Popular</span> : null}
                </div>
                <p className="mt-1 text-xs text-text-muted-v4">{row.category}</p>
                <p className="mt-5 text-lg font-semibold text-text-primary-v4">{formatPaise(row.pricePaise)}<span className="text-sm font-normal text-text-muted-v4"> / year</span></p>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <Link href={`/vaulthost/domains/${row.slug}/`} className="text-signal hover:underline">Search {row.tld}</Link>
                  <Link href={domainCheckoutHref(row.planId)} className="text-text-secondary-v4 hover:text-text-primary-v4">Buy</Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-8 text-sm text-text-secondary-v4">No extensions match that filter.</p>
        )}
      </section>

      <section className="border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <h2 className="v4-display text-3xl sm:text-4xl text-text-primary-v4">Everything you need to run your domain</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-hairline bg-ink p-6">
                <Icon className="h-6 w-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-lg font-medium text-text-primary-v4">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <h2 className="v4-display text-3xl sm:text-4xl text-text-primary-v4">From search to live in four steps</h2>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-hairline p-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-signal/15 text-sm font-semibold text-signal">{i + 1}</span>
              <h3 className="mt-4 font-medium text-text-primary-v4">{step.title}</h3>
              <p className="mt-1 text-sm text-text-secondary-v4">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-hairline bg-ink-surface p-7">
            <ArrowLeftRight className="h-6 w-6 text-signal" aria-hidden />
            <h3 className="mt-4 text-xl font-medium text-text-primary-v4">Already own a domain?</h3>
            <p className="mt-2 text-text-secondary-v4">Move it to VaultHost with your transfer code. Our team reviews each request before submitting it.</p>
            <Link href="/vaulthost/domains/transfer/" className="mt-5 inline-flex items-center gap-2 text-signal">Start a transfer <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="rounded-2xl border border-hairline bg-ink-surface p-7">
            <Network className="h-6 w-6 text-signal" aria-hidden />
            <h3 className="mt-4 text-xl font-medium text-text-primary-v4">Add VaultDNS</h3>
            <p className="mt-2 text-text-secondary-v4">
              Host DNS zones for domains registered anywhere{DNS_STARTER ? `, from ${formatPaise(DNS_STARTER.price_monthly_paise)}/month` : ''}. Zones go live after registrar nameserver delegation.
            </p>
            <div className="mt-5 flex flex-wrap gap-5">
              <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-signal">Explore VaultDNS <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/vaulthost/kb/transfer-dns-godaddy/" className="text-text-secondary-v4 hover:text-text-primary-v4">DNS setup guide</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-hairline bg-ink-surface">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <h2 className="v4-display text-3xl text-text-primary-v4">Frequently asked questions</h2>
          <div className="mt-6 divide-y divide-hairline border-y border-hairline">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group py-4">
                <summary className="cursor-pointer list-none flex justify-between gap-4 font-medium text-text-primary-v4">
                  {faq.q}
                  <span className="text-signal group-open:rotate-45 transition-transform" aria-hidden>+</span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{faq.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-sm text-text-secondary-v4">Need help? {CONTACT.email.support} · {CONTACT.phone.primary}</p>
          <p className="mt-3 text-xs text-text-muted-v4">Prices are listed in INR. {CATALOG_TAX_CARD_NOTE}.</p>
        </div>
      </section>
    </div>
  );
}
