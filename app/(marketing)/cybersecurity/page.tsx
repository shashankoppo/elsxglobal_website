import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Headphones,
  KeyRound,
  Lock,
  MessageSquare,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const PAGE_PATH = '/cybersecurity';
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const RETAINERS = getActivePlans('retainer');
const WAF_STARTER = getPlan('waf-starter');
const ONION_STARTER = getPlan('onion-hosting-starter');

const CATALOG_ROWS = [WAF_STARTER, ONION_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const CHILD_LANDINGS = [
  {
    icon: ShieldCheck,
    title: 'Services cybersecurity bookmark',
    href: '/services/cloud-devops/cybersecurity/',
    hrefLabel: 'Open the services landing',
    description:
      'The ELSxGlobal services page maps WAF policy inventory, session MFA, org IAM, incident tickets, and retainers. There is no pentest catalog SKU and no 24/7 SOC.',
  },
  {
    icon: Lock,
    title: 'VaultWAF policy inventory',
    href: '/vaulthost/waf/',
    hrefLabel: 'Open VaultWAF',
    description:
      'Paid waf-starter stores detect or block policy on /portal/cloud/waf. Adapter status stays later. Hits and blocked counts stay unpublished.',
  },
  {
    icon: Ticket,
    title: 'DDoS and incident tickets',
    href: '/vaulthost/ddos/',
    hrefLabel: 'Open the incident landing',
    description:
      'ddos-protect-starter is the paid incident SKU. Paid services report incidents on Portal Support with a service id. A ticket is a staff thread, not a scrubbing network.',
  },
  {
    icon: KeyRound,
    title: 'Session, MFA, and org IAM',
    href: '/vaulthost/zero-trust/',
    hrefLabel: 'Open the session landing',
    description:
      'Portal sign-in, optional authenticator TOTP, organization roles, and company seats. There is no identity-proxy hostname and no VPN-replacement fleet.',
  },
  {
    icon: ShieldCheck,
    title: 'VaultHost security overview',
    href: '/vaulthost/security/',
    hrefLabel: 'Open the security overview',
    description:
      'ISO 27001-aligned wording. Payments use PCI-DSS compliant payment processing via Razorpay. A facility certification is not claimed.',
  },
];

const SHIPPED_MAP = [
  {
    icon: ShieldCheck,
    title: 'No pentest, SOC, or VAPT SKU',
    detail:
      'The plan registry has no penetration-testing, SOC, VAPT, or security-audit category. Checkout rejects ids that are not published. This hub does not invent a CVE-report tariff, a 24-hour alert clock, or a counted engagement total.',
  },
  {
    icon: Lock,
    title: 'WAF is policy inventory',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) stores detect or block policy on /portal/cloud/waf. GET /api/cloud/waf returns that inventory. Live blocking waits for the adapter.`
      : 'WAF plans store policy inventory. Live blocking waits for the adapter.',
  },
  {
    icon: KeyRound,
    title: 'Portal access is session and org IAM',
    detail:
      'Portal APIs confirm the signed-in user. Optional authenticator TOTP lives on /portal/profile. Organization roles are owner, operator, billing, and viewer at /portal/organization. Those roles never grant staff admin.',
  },
  {
    icon: Ticket,
    title: 'Incident work starts as a support ticket',
    detail:
      'Signed-in customers open /portal/support with a service id. A ticket is a staff thread. It does not mint a scrubbing network, a published attack graph, or a 24/7 operations floor.',
  },
  {
    icon: Headphones,
    title: 'Staff hours are retainers',
    detail:
      'Support and DevOps retainers publish monthly hours from the plan registry. Buying a retainer does not staff a round-the-clock SOC and does not run a pentest.',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No 24/7 SOC or threat-hunting fleet',
    detail:
      'This hub does not sell round-the-clock monitoring, a staffed operations floor, phishing simulations, persistence testing, or a published critical-alert clock.',
  },
  {
    title: 'No pentest, VAPT, or red-team product',
    detail:
      'There is no pentest SKU, no mobile binary lab, and no red-team engagement card in the plan registry. This hub does not sell third-party cloud posture audits.',
  },
  {
    title: 'No invented detection rates or breach counts',
    detail:
      'This hub does not publish a counted pentest total, a vulnerability-found percentage, a client-breach count, or a detection-rate figure.',
  },
  {
    title: 'No facility certification or Type II audit report',
    detail:
      'Compliance wording on this site is ISO 27001-aligned. A facility certification, a SOC 2 Type I or Type II audit report, and auditor-accepted pentest packets are not claimed here. Payments use PCI-DSS compliant payment processing via Razorpay.',
  },
];

const FAQS = [
  {
    question: 'What does this /cybersecurity hub sell?',
    answer:
      'It maps shipped desks: WAF policy inventory, portal session and org IAM, incident tickets, and retainers. Adjacent paid SKUs are waf-starter and onion-hosting-starter. There is no pentest, SOC, VAPT, or DDoS catalog SKU.',
  },
  {
    question: 'Does ELSxGlobal run a 24/7 SOC?',
    answer:
      'Incident work is a support ticket with a service id. Support and DevOps retainers publish monthly hours. Those retainers are staff hours. They are not a round-the-clock SOC.',
  },
  {
    question: 'Where do I store WAF policy?',
    answer:
      'Buy waf-starter, sign in, and open /portal/cloud/waf. Saving detect or block mode does not attach live blocking until the adapter is live.',
  },
  {
    question: 'How do I report an incident?',
    answer:
      'Open /portal/support with the service id, what you observed, and when it started. The DDoS landing at /vaulthost/ddos describes that ticket path. A public lead on the contact page or POST /api/portal/contact is a conversation. It is not a SOC alert.',
  },
  {
    question: 'What do the adjacent catalog plans cost?',
    answer: CATALOG_ROWS.length
      ? CATALOG_ROWS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') + `. ${CATALOG_TAX_CARD_NOTE}. Those SKUs sell policy or hostname inventory. A SOC is not claimed.`
      : `WAF and onion prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a SOC product.`,
  },
  {
    question: 'Where are the dedicated security landings?',
    answer:
      'The services bookmark is /services/cloud-devops/cybersecurity. WAF policy is at /vaulthost/waf. Session, MFA, and org IAM are at /vaulthost/zero-trust. Incident tickets are at /vaulthost/ddos. The overview at /vaulthost/security uses ISO 27001-aligned wording.',
  },
];

export default function CybersecurityHubPage() {
  return (
    <main className="v4-page bg-ink text-text-primary-v4 min-h-screen">
      <PageHeroV4
        eyebrow="Cybersecurity desks"
        title={
          <span className="v4-display">
            WAF policy, session IAM, and incident tickets.{' '}
            <span className="text-signal">No 24/7 SOC SKU.</span>
          </span>
        }
        description="This ELSxGlobal hub maps shipped security desks. There is no pentest catalog SKU, no VAPT product, and no 24/7 SOC. VaultWAF stores detect or block policy. Portal access uses a verified session, optional authenticator TOTP, and organization roles. Incidents go to Portal Support. Staff hours are retainers. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/services/cloud-devops/cybersecurity/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Services cybersecurity landing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Ask sales about security desks <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </PageHeroV4>

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Policy</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">WAF detect or block inventory</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Session</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">MFA and organization roles</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Ticket</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Incident or support conversation</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">Dedicated security landings</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              This bookmark stays at {PAGE_PATH}. Each landing below maps a shipped desk or a staff
              conversation.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {CHILD_LANDINGS.map((item, i) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.title} delay={i * 80}>
                  <PanelCard className="h-full p-8 border border-hairline">
                    <Icon className="w-8 h-8 text-signal mb-4" />
                    <h3 className="text-xl font-semibold mb-2">{item.title}</h3>
                    <p className="text-text-secondary-v4">{item.description}</p>
                    <Link href={item.href} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                      {item.hrefLabel} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </PanelCard>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">What ships for security today</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {SHIPPED_MAP.map((item, i) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.title} delay={i * 50}>
                  <PanelCard className="h-full p-6 border border-hairline">
                    <Icon className="w-8 h-8 text-signal mb-4" />
                    <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                    <p className="text-text-secondary-v4 text-sm">{item.detail}</p>
                  </PanelCard>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">India GA checkout and offices</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Self-serve checkout uses India GA location ids. Published offices are registry records.
              Neither list is a counted SOC region map.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <PanelCard className="p-6 border border-hairline">
              <h3 className="text-xl font-medium mb-4">India GA checkout ids</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
            </PanelCard>
            <PanelCard className="p-6 border border-hairline">
              <h3 className="text-xl font-medium mb-4">Published offices</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                Checkout location ids are fulfillment labels for hosting SKUs.
              </p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">What this hub does not sell</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="p-6 border border-hairline">
                <h3 className="text-lg font-medium mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">Adjacent catalog rows from the registry</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Prices are read from the plan registry. {CATALOG_TAX_CARD_NOTE}. These SKUs sell WAF
              policy, onion hostname inventory, or staff hours. They are not a SOC product. DDoS has
              no catalog SKU.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {CATALOG_ROWS.map((plan) => (
              <PanelCard key={plan.id} className="p-5 border border-hairline">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id}
                </p>
                <h3 className="text-lg font-semibold mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-1">{plan.short_description}</p>
                <p className="text-xl font-semibold mt-3">
                  {paiseToRupees(plan.price_monthly_paise)}
                  <span className="text-sm font-normal text-text-muted-v4"> /mo · {CATALOG_TAX_CARD_NOTE}</span>
                </p>
                <Link
                  href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                  className="text-sm text-signal inline-flex items-center gap-1 mt-3"
                >
                  Order monthly <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="p-5 border border-hairline">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id}
                </p>
                <h3 className="text-lg font-semibold mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-1">{plan.short_description}</p>
                <p className="text-xl font-semibold mt-3">
                  {paiseToRupees(plan.price_monthly_paise)}
                  <span className="text-sm font-normal text-text-muted-v4"> /mo · {CATALOG_TAX_CARD_NOTE}</span>
                </p>
                {plan.retainer_hours_monthly ? (
                  <p className="text-sm text-text-secondary-v4 mt-2">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <Link
                  href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                  className="text-sm text-signal inline-flex items-center gap-1 mt-3"
                >
                  Order monthly <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <h2 className="text-3xl font-semibold text-center mb-12">
            Questions before you treat this as a SOC product
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="p-6 border border-hairline">
                <h3 className="text-lg font-medium mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section-sm border-t border-hairline">
        <div className="container mx-auto px-4 max-w-3xl">
          <h2 className="text-3xl font-bold mb-4 text-center">Next steps</h2>
          <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
            <li>Confirm there is no pentest, SOC, or VAPT SKU. Do not check out a security id that is not in the registry.</li>
            <li>Buy waf-starter and store detect or block policy on the portal desk.</li>
            <li>Read adapter status before you assume live blocking.</li>
            <li>Enroll TOTP and invite org members if you need session and IAM controls.</li>
            <li>Open Portal Support with the service id if a paid plan has an incident.</li>
            <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
          </ol>
          <p className="mt-6 text-sm text-text-muted-v4 text-center">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
            {CONTACT.phone.secondary}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
              VaultWAF landing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/ddos/" className="inline-flex items-center gap-2 text-sm text-signal">
              Incident tickets <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/zero-trust/" className="inline-flex items-center gap-2 text-sm text-signal">
              Session, MFA, and org IAM <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/cybersecurity-hub-shipped-desks/" className="inline-flex items-center gap-2 text-sm text-signal">
              How this hub maps to shipped desks <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact sales <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="text-xs text-text-muted-v4 mt-6 text-center">
            <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {PAGE_PATH}. The
            shipped purchase path is WAF policy inventory or a support retainer.
          </p>
        </div>
      </section>
    </main>
  );
}
