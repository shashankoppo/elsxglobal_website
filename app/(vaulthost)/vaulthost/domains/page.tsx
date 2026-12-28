'use client';

import Link from 'next/link';
import { DomainSearch } from './domain-search';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Globe,
  KeyRound,
  ListChecks,
  Lock,
  Network,
  Shield,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { DNS_RECORD_TYPES } from '@/lib/dns/records';
import { getActivePlans, getPlan } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

function tldFromPlanName(name: string) {
  return name.replace(/\s+Domain Registration$/i, '');
}

const DOMAIN_PLANS = getActivePlans('domains');
const DNS_STARTER = getPlan('dns-starter');

const ORDER_STATUSES = [
  {
    label: 'Pending payment',
    detail:
      'Checkout creates a hosting order for the TLD SKU. The domain is not registered at this step. Coupons and credits wait until the order is claimed after payment.',
  },
  {
    label: 'Paid, pending provisioning',
    detail:
      'After payment the order is claimed and a service row is stored as pending provisioning. A live registrar confirmation is not invented on this page.',
  },
  {
    label: 'Staff or registrar adapter',
    detail:
                  'Fulfillment registers the name at NameSilo when domain purchasing is enabled and the API key is saved. Otherwise staff complete the registration. A public check runs only while that registrar answers.',
  },
  {
    label: 'Active only after delivery',
    detail:
      'The service stays awaiting credentials or provisioning until staff record the outcome. An empty portal list means nothing has been delivered yet.',
  },
];

const DNS_STATUSES = [
  {
    label: 'Inventory',
    detail:
      'Default while VaultDNS is not configured. Zones and records are stored for the signed-in account. Public resolvers do not read this inventory.',
  },
  {
    label: 'Stored',
    detail:
      'Shown when the DNS backend is configured and the change was sent to that backend. Public answers still wait on registrar nameserver delegation.',
  },
  {
    label: 'Pending delegation',
    detail:
      'New zones start here. Nameserver values are inventory until staff issue delegation targets and the registrar points the domain at them.',
  },
  {
    label: 'DNSSEC not signed',
    detail:
      'New zones store DNSSEC as disabled. One-click signing, DoH, and vanity nameservers are confirmed with sales when they are offered for your zone.',
  },
];

export default function VaultDomainsPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultDomains"
        title={
          <>
            Paid TLD checkout.{' '}
            <span className="text-signal">DNS lives on a separate desk.</span>
          </>
        }
        description="Buy a catalog domain registration SKU in INR for 1 to 10 years. Tax follows the buyer billing country. Availability is checked against NameSilo only when that registrar is enabled and the API key answers. After payment, lock, nameservers, and renewal sit on the signed-in Domains desk. Zones and records are created later on the DNS desk. Public resolution depends on registrar nameserver delegation. This is not a global anycast DNS network, and it is not a BGP DNS-01 certificate plane."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {DOMAIN_PLANS.length}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Catalog TLD SKUs</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1–10 yr</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Checkout term</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Or registrar adapter</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <DomainSearch />
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for domains today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                VaultDomains sells the catalog TLD SKUs below. VaultDNS is a separate paid zone
                inventory. Registration, DNS publication, and TLS certificates are three different
                planes. None of them is a global anycast fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Globe className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog checkout</h3>
                <p className="text-text-secondary-v4">
                  Each TLD is a plan-registry SKU priced per year. Checkout asks for the domain
                  name and a 1–10 year term. Payment is Razorpay. PCI-DSS compliant payment processing is via Razorpay.
                  Enter the full name at checkout. The availability check marks a name available or taken only when NameSilo answers.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <ListChecks className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Fulfillment after pay</h3>
                <p className="text-text-secondary-v4">
                  A paid domain order becomes a pending-provisioning service. Staff complete the
                  registrar step, or the registrar adapter runs when domain purchasing is enabled.
                  Instant registry lock, auto-renew, and included SSL are not claimed here.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">WHOIS privacy</h3>
                <p className="text-text-secondary-v4">
                  Privacy is included only when the registrar that fulfills the TLD supports it.
                  The SKU lists that condition. This page does not promise free privacy on every
                  extension. Public registry RDAP is on the WHOIS notes URL and does not return registrant contacts.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Network className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Optional VaultDNS</h3>
                <p className="text-text-secondary-v4">
                  DNS is optional and separately entitled. After a DNS plan is on the same login,
                  open the portal DNS desk, create a zone, and save records. Zone creates stay
                  closed with HTTP 402 until that DNS plan is on the account.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Registrar delegation</h3>
                <p className="text-text-secondary-v4">
                  Saving a zone does not make VaultHost authoritative on the public internet. You
                  still point the registrar at the nameservers staff issue. Listed names stay
                  inventory until that delegation is done and the DNS backend is serving.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Account isolation</h3>
                <p className="text-text-secondary-v4">
                  The DNS desk reads and writes the signed-in session only. Another tenant cannot
                  list your zones. Create, edit, and delete pass the Action Gateway confirmation
                  path before inventory changes.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              How to create zones and records
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Domain checkout does not open the DNS desk by itself. Use these steps after you
              decide whether the name is registered here or already sits at another registrar.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">DNS desk steps</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Sign in on elsxglobal.com. Zone creates use the same login that owns the DNS plan.</li>
                <li>
                  Checkout DNS Zones Starter
                  {DNS_STARTER ? ` at ${formatInr(DNS_STARTER.price_monthly_paise)}/mo` : ''} in INR.
                  {CATALOG_TAX_CARD_NOTE}.
                </li>
                <li>Open the portal DNS desk and add a zone such as example.com. Status starts as pending delegation.</li>
                <li>
                  Add records. Supported types: {DNS_RECORD_TYPES.join(', ')}. Names are @, a label,
                  a hostname in the zone, or a wildcard. TTL must be 60 to 86400 seconds. Default TTL is 300.
                </li>
                <li>
                  Copy nameserver next steps from the desk. If none are issued, staff provide
                  delegation targets after VaultDNS is configured.
                </li>
                <li>Change nameservers at the registrar. Confirm with a lookup against the nameserver you were given.</li>
              </ol>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Backend and publication</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>
                  When PowerDNS is configured, the desk reports that the VaultDNS adapter is
                  configured. Changes are stored and sent to that backend.
                </li>
                <li>
                  When it is not configured, records stay inventory only. Cache purge returns an
                  error and nothing is purged.
                </li>
                <li>Record status is inventory until the backend is configured, then stored after a successful publish.</li>
                <li>Empty zone lists stay empty. Sample domains are not invented.</li>
                <li>There is no anycast propagation simulator and no competitor latency table on this product.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Statuses you will see
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Domain orders and DNS inventory use different labels. Neither set is a published
              uptime SLA.
            </p>
          </ScrollReveal>
          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">Domain order</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
            {ORDER_STATUSES.map((status) => (
              <PanelCard key={status.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{status.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{status.detail}</p>
              </PanelCard>
            ))}
          </div>
          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">DNS desk</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {DNS_STATUSES.map((status) => (
              <PanelCard key={status.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{status.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{status.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  How to buy a catalog TLD
                </h2>
                <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Pick a TLD from the catalog table. Prices come from the plan registry in paise per year.</li>
                  <li>Sign in, open checkout, type the domain, and choose 1–10 years. The payable total is the year price times that term.</li>
                  <li>Pay in INR. {CATALOG_TAX_CARD_NOTE}. Domain SKUs are term products, not monthly compute.</li>
                  <li>Wait while the service stays pending provisioning. Do not expect a live WHOIS row on this page.</li>
                  <li>After delivery, open Portal → Domains to lock the name, save nameservers, email a transfer code, and renew.</li>
                  <li>If you also want zone hosting, buy the DNS plan and follow the desk steps above.</li>
                  <li>For transfer, sign in on the transfer page and submit the authorization code. Staff review it before NameSilo is charged.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link
                    href="/portal/domains/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Open the Domains desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/cloud/dns/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Open the DNS desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultDNS landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/domains/transfer/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Transfer notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/kb/transfer-dns-godaddy/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    DNS delegation notes <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this product</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No fake taken or available results. A live check runs only when the NameSilo API answers.</li>
                  <li>No bundled free SSL, auto-renew guarantee, registry lock, or bulk console for thousands of names.</li>
                  <li>No anycast, BGP DNS, millisecond propagation, or world-fastest DNS claim.</li>
                  <li>No BGP Anycast DNS-01 certificate issuance on this domains plane.</li>
                  <li>No unattended transfer submit, free extra year, or published 5–7 day transfer timer.</li>
                  <li>The WHOIS URL can read public registry RDAP. It does not publish registrant contact data, bulk WHOIS, or privacy detection.</li>
                  <li>GeoDNS, weighted routing, automatic failover, DNSSEC one-click, and vanity nameservers are not sold as live features here.</li>
                  <li>INR billing stays on registry list prices. {CATALOG_TAX_NOTE} Domain data handling stays on this operator plane.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-2xl sm:text-3xl font-bold text-text-primary-v4 text-center mb-4">
            Catalog TLD registration SKUs
          </h2>
          <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-8">
            One-year catalog price from the plan registry. Checkout can buy 1–10 years at that
            year price. {CATALOG_TAX_CARD_NOTE}. Transfer amounts are confirmed at fulfillment.
            Checkout still needs the exact domain typed in.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-ink-surface-2 border-b border-hairline">
                  <th className="py-3 px-4 text-left font-medium text-text-muted-v4">TLD</th>
                  <th className="py-3 px-4 text-left font-medium text-text-muted-v4">SKU</th>
                  <th className="py-3 px-4 text-right font-medium text-text-muted-v4">1-year registration</th>
                  <th className="py-3 px-4 text-center font-medium text-text-muted-v4">Checkout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {DOMAIN_PLANS.map((plan) => (
                  <tr key={plan.id} className={plan.is_popular ? 'bg-signal/5' : ''}>
                    <td className="py-3.5 px-4 font-bold text-text-primary-v4">
                      <Link href={`/vaulthost/domains/${plan.id.replace(/^domain-/, '')}/`} className="hover:text-signal">
                        {tldFromPlanName(plan.name)}
                      </Link>
                      {plan.is_popular ? (
                        <span className="ml-2 text-[10px] bg-signal text-ink font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Popular
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-text-secondary-v4">{plan.id}</td>
                    <td className="py-3.5 px-4 text-right font-semibold text-signal">
                      {formatInr(plan.price_annual_paise)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Link
                        href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual&years=1`}
                        className="v4-btn-primary text-xs px-3.5 py-1.5 rounded-btn inline-block font-medium hover:opacity-90"
                      >
                        Checkout
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {DOMAIN_PLANS[0] ? (
            <ul className="mt-6 space-y-2 text-sm text-text-secondary-v4 max-w-2xl mx-auto">
              {DOMAIN_PLANS[0].features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
