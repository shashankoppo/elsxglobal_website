'use client';

import Link from 'next/link';
import { DomainPricingTable } from '@/components/domains/domain-pricing-table';
import { useDomainPricing } from '@/components/domains/use-domain-pricing';
import { ArrowRight, ArrowLeftRight, CalendarClock, Globe, KeyRound, LayoutDashboard, Lock, Mail, Network, Search, Server, ShieldCheck } from 'lucide-react';
import { DomainNav } from '@/components/domains/domain-nav';
import { DomainSearch } from '@/components/domains/domain-search';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { CONTACT } from '@/lib/contact';
import { formatPaise } from '@/lib/i18n/format';
import { getActivePlans, getPlan, type PlanCategory } from '@/lib/platform/plan-registry';

const DNS_STARTER = getPlan('dns-starter');

function fromPrice(category: PlanCategory): number | undefined {
  const prices = getActivePlans(category).map((plan) => plan.price_monthly_paise).filter((price) => price > 0);
  return prices.length ? Math.min(...prices) : undefined;
}

const TOOLS = [
  { icon: Search, title: 'WHOIS lookup', body: 'Check the registrar, dates, and nameservers of any domain.', href: '/vaulthost/domains/whois/' },
  { icon: ArrowLeftRight, title: 'Transfer a domain', body: 'Move an existing domain to VaultHost.', href: '/vaulthost/domains/transfer/' },
  { icon: Network, title: 'DNS hosting', body: 'Manage zones and records with VaultDNS.', href: '/vaulthost/dns/' },
  { icon: LayoutDashboard, title: 'Domain manager', body: 'Renew, lock, and configure the domains you own.', href: '/portal/domains/' },
];

const COMPANIONS = [
  { icon: Server, title: 'Web hosting', body: 'Put a website on your new domain.', href: '/vaulthost/shared/', price: fromPrice('shared_hosting'), unit: 'mo' },
  { icon: Mail, title: 'Business email', body: 'Create mailboxes on your domain.', href: '/vaulthost/email/', price: fromPrice('email_hosting'), unit: 'mo' },
  { icon: ShieldCheck, title: 'SSL certificates', body: 'Secure your domain with HTTPS.', href: '/vaulthost/ssl/', price: fromPrice('ssl'), unit: 'yr' },
];

const FEATURES = [
  { icon: Lock, title: 'Transfer lock', body: 'Lock your domain from the manager to block unwanted transfers, and unlock it when you are ready to move.' },
  { icon: ShieldCheck, title: 'WHOIS privacy', body: 'Turn privacy on or off for extensions where our registrar partner supports it.' },
  { icon: Network, title: 'DNS records', body: 'Add and edit A, AAAA, CNAME, MX, TXT, SRV, and CAA records for domains using the default nameservers.' },
  { icon: Globe, title: 'Custom nameservers', body: 'Point your domain at any DNS provider. Public resolution follows registrar nameserver delegation.' },
  { icon: CalendarClock, title: 'Renewals', body: 'See days remaining, forecast renewal costs, and renew from your dashboard or through renewal billing.' },
  { icon: KeyRound, title: 'Transfer out', body: 'Unlock your domain and request the transfer code by email whenever you need it.' },
];

const STEPS = [
  { title: 'Search', body: 'Enter a name and compare every extension we sell.' },
  { title: 'Choose a term', body: 'Pick up to 10 years and see the full cost before you pay.' },
  { title: 'Pay securely', body: 'Checkout runs through Razorpay in INR.' },
  { title: 'Manage', body: 'Your domain appears in the portal once registration is confirmed.' },
];

const FAQS = [
  { q: 'Who registers my domain?', a: 'VaultHost is a NameSilo reseller. Orders are registered through NameSilo, and our team completes any order that needs manual handling.' },
  { q: 'How long can I register a domain for?', a: 'Most extensions allow 1 to 10 years. The first year uses the registration price and each additional year uses the renewal price.' },
  { q: 'Does my domain renew automatically?', a: 'With renewal billing on, we issue a renewal invoice before expiry. It is collected from your wallet balance or sent as a payment link, and the domain renews once paid. You can also renew manually from the domain manager.' },
  { q: 'Is WHOIS privacy included?', a: 'Privacy is available on extensions where the registrar supports it. You can manage it from your dashboard.' },
  { q: 'Can I use my own DNS?', a: 'Yes. Edit records on the default nameservers, switch to custom nameservers, or add a VaultDNS plan.' },
  { q: 'Can I buy a premium domain?', a: 'Premium names are not sold at the listed price. Contact our team for a quote.' },
];

export default function VaultDomainsPage() {
  const book = useDomainPricing();
  const tlds = book.rates.filter((row) => row.enabled);
  const featured = tlds.filter((row) => row.popular).concat(tlds.filter((row) => !row.popular)).slice(0, 6);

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

      <section aria-label="Domain tools" className="border-b border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto grid gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {TOOLS.map(({ icon: Icon, title, body, href }) => (
            <Link key={title} href={href} className="group flex gap-3 rounded-2xl border border-hairline bg-ink p-4 hover:border-signal/60 transition-colors">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden />
              <span>
                <span className="block font-medium text-text-primary-v4 group-hover:text-signal">{title}</span>
                <span className="mt-1 block text-sm text-text-secondary-v4">{body}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-24">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="v4-display text-3xl sm:text-4xl text-text-primary-v4">Domain pricing</h2>
            <p className="mt-2 text-text-secondary-v4">Registration, renewal, and transfer prices for every extension. {CATALOG_TAX_CARD_NOTE}.</p>
          </div>
          <Link href="/vaulthost/domains/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">Open cost calculator <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <DomainPricingTable />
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

        <h2 className="mt-14 v4-display text-3xl text-text-primary-v4">Build on your domain</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {COMPANIONS.map(({ icon: Icon, title, body, href, price, unit }) => (
            <Link key={title} href={href} className="group rounded-2xl border border-hairline p-6 hover:border-signal/60 transition-colors">
              <Icon className="h-6 w-6 text-signal" aria-hidden />
              <h3 className="mt-4 text-lg font-medium text-text-primary-v4 group-hover:text-signal">{title}</h3>
              <p className="mt-1 text-sm text-text-secondary-v4">{body}</p>
              {price ? <p className="mt-4 text-sm text-signal">From {formatPaise(price)}/{unit}</p> : null}
            </Link>
          ))}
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
