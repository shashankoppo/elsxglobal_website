'use client';

import Link from 'next/link';
import { DomainPricingTable } from '@/components/domains/domain-pricing-table';
import { useDomainPricing } from '@/components/domains/use-domain-pricing';
import { ArrowRight, ArrowLeftRight, CalendarClock, Globe, KeyRound, LayoutDashboard, Lock, Mail, Network, Search, Server, ShieldCheck } from 'lucide-react';
import { DomainNav } from '@/components/domains/domain-nav';
import { DomainSearch } from '@/components/domains/domain-search';
import { VhConsole, VhCta, VhFaq, VhFeature, VhHeading, VhSection, VhSteps } from '@/components/vaulthost/kit';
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
  const cheapest = tlds.reduce<(typeof tlds)[number] | undefined>((low, row) => (!low || row.pricePaise < low.pricePaise ? row : low), undefined);

  return (
    <div className="v4-page bg-ink min-h-screen">
      <DomainNav active="search" />

      <section className="vh-hero">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="text-center">
            <span className="vh-eyebrow"><Globe className="h-3.5 w-3.5" aria-hidden />VaultHost Domains</span>
            <h1 className="v4-display mt-6 text-4xl leading-[1.05] text-text-primary-v4 sm:text-6xl">Find the name for <span className="text-signal">your next idea</span></h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-text-secondary-v4 sm:text-lg">
              Search, register, and manage your domains alongside your hosting, email, and DNS.
            </p>
          </div>
          <div className="mx-auto mt-10 max-w-4xl">
            <DomainSearch />
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {featured.map((row) => (
              <Link key={row.planId} href={`/vaulthost/domains/${row.slug}/`} className="vh-card vh-card-hover px-4 py-4 text-center">
                <span className="v4-display block text-2xl text-text-primary-v4">{row.tld}</span>
                <span className="mt-1 block text-xs text-text-muted-v4">{formatPaise(row.pricePaise)}/yr</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="Domain tools" className="border-b border-hairline bg-ink-surface">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {TOOLS.map(({ icon: Icon, title, body, href }) => (
            <Link key={title} href={href} className="vh-card vh-card-hover group flex gap-4 p-5">
              <span className="vh-icon"><Icon className="h-5 w-5" aria-hidden /></span>
              <span>
                <span className="block font-semibold text-text-primary-v4 group-hover:text-signal">{title}</span>
                <span className="mt-1 block text-sm text-text-secondary-v4">{body}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <VhSection id="pricing">
        <VhHeading
          eyebrow="Pricing"
          title="Domain pricing"
          body={`Registration, renewal, and transfer prices for every extension. ${CATALOG_TAX_CARD_NOTE}.`}
          action={{ href: '/vaulthost/domains/pricing/', label: 'Open cost calculator' }}
        />
        <DomainPricingTable />
      </VhSection>

      <VhSection band>
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-signal">Domain manager</p>
            <h2 className="v4-display text-3xl text-text-primary-v4 sm:text-4xl">Everything you need to run your domain</h2>
            <p className="mt-4 text-lg text-text-secondary-v4">Control security, DNS, and renewals for every domain from one dashboard.</p>
            <Link href="/portal/domains/" className="v4-btn-primary mt-8 inline-flex items-center gap-2 px-6 py-3 text-sm">Open domain manager <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <VhConsole title="portal / domains">
            <dl className="divide-y divide-white/10 px-5">
              {[['Extensions available', String(tlds.length)], ['Lowest registration', cheapest ? `${cheapest.tld} · ${formatPaise(cheapest.pricePaise)}/yr` : '—'], ['Registration term', 'Up to 10 years'], ['DNS record types', 'A, AAAA, CNAME, MX, TXT, SRV, CAA'], ['Protection', 'Transfer lock, WHOIS privacy']].map(([key, value]) => (
                <div key={key} className="flex items-center justify-between gap-4 py-4 text-sm"><dt className="text-slate-400">{key}</dt><dd className="text-right font-medium text-slate-100">{value}</dd></div>
              ))}
            </dl>
          </VhConsole>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon, title, body }) => <VhFeature key={title} icon={icon} title={title} body={body} />)}
        </div>
      </VhSection>

      <VhSection>
        <VhHeading center eyebrow="How it works" title="From search to live in four steps" />
        <VhSteps steps={STEPS} />
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <div className="vh-card vh-card-featured p-8">
            <span className="vh-icon"><ArrowLeftRight className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-2xl font-semibold text-text-primary-v4">Already own a domain?</h3>
            <p className="mt-2 text-text-secondary-v4">Move it to VaultHost with your transfer code. Our team reviews each request before submitting it.</p>
            <Link href="/vaulthost/domains/transfer/" className="v4-btn-primary mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm">Start a transfer <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <div className="vh-card p-8">
            <span className="vh-icon"><Network className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-2xl font-semibold text-text-primary-v4">Add VaultDNS</h3>
            <p className="mt-2 text-text-secondary-v4">
              Host DNS zones for domains registered anywhere{DNS_STARTER ? `, from ${formatPaise(DNS_STARTER.price_monthly_paise)}/month` : ''}. Zones go live after registrar nameserver delegation.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <Link href="/vaulthost/dns/" className="v4-btn-secondary inline-flex items-center gap-2 px-5 py-2.5 text-sm">Explore VaultDNS <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              <Link href="/vaulthost/kb/transfer-dns-godaddy/" className="text-sm text-text-secondary-v4 hover:text-text-primary-v4">DNS setup guide</Link>
            </div>
          </div>
        </div>
      </VhSection>

      <VhSection band>
        <VhHeading eyebrow="Grow" title="Build on your domain" />
        <div className="grid gap-5 md:grid-cols-3">
          {COMPANIONS.map(({ icon, title, body, href, price, unit }) => (
            <VhFeature key={title} icon={icon} title={title} body={body} href={href} footer={price ? <span className="text-sm font-semibold text-signal">From {formatPaise(price)}/{unit}</span> : undefined} />
          ))}
        </div>
      </VhSection>

      <VhFaq faqs={FAQS.map((faq) => ({ question: faq.q, answer: faq.a }))}>
        <p className="mt-6 text-xs text-text-muted-v4">Prices are listed in INR. {CATALOG_TAX_CARD_NOTE}.</p>
      </VhFaq>

      <VhCta
        title="Your domain is one search away"
        body={`Need help? ${CONTACT.email.support} · ${CONTACT.phone.primary}`}
        primary={{ href: '#domain-search', label: 'Search domains' }}
        secondary={{ href: '/vaulthost/domains/transfer/', label: 'Transfer a domain' }}
      />
    </div>
  );
}

