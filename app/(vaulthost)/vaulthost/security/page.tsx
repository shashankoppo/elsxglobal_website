import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  KeyRound,
  Lock,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { MAX_OPEN_MAPPINGS } from '@/lib/onion/inventory';
import { MAX_POLICY_ROWS } from '@/lib/waf/inventory';

const WAF_STARTER = getPlan('waf-starter');
const ONION_STARTER = getPlan('onion-hosting-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const ADJACENT_PLANS = [WAF_STARTER, ONION_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const CHILD_LANDINGS = [
  {
    title: 'VaultWAF policy inventory',
    href: '/vaulthost/waf/',
    hrefLabel: 'Open VaultWAF',
    detail:
      'Paid waf-starter stores detect or block policy on /portal/cloud/waf. Adapter status stays later. Hits and blocked counts stay unpublished.',
  },
  {
    title: 'Session, MFA, and org IAM',
    href: '/vaulthost/zero-trust/',
    hrefLabel: 'Open the session landing',
    detail:
      'Portal sign-in, optional authenticator TOTP, organization roles, and company seats. There is no identity-proxy hostname and no VPN-replacement fleet.',
  },
  {
    title: 'DDoS and incident tickets',
    href: '/vaulthost/ddos/',
    hrefLabel: 'Open the incident landing',
    detail:
      'ddos-protect-starter is the paid incident SKU. Paid services report incidents on Portal Support with a service id. A ticket is a staff thread, not a scrubbing network.',
  },
  {
    title: 'Bot Management honesty',
    href: '/vaulthost/bot-management/',
    hrefLabel: 'Open the bot landing',
    detail:
      'There is no Bot Management catalog SKU, no bot-score desk, and no live challenge fleet. Adjacent paths are WAF policy inventory and this website’s control-plane rate limits.',
  },
  {
    title: 'Onion hostname after staff record it',
    href: '/vaulthost/onion/',
    hrefLabel: 'Open the onion landing',
    detail: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) stores privacy-ingress inventory. An onion hostname appears only after staff record it.`
      : 'Onion inventory waits for staff to record a hostname.',
  },
  {
    title: 'ELSxGlobal cybersecurity hub',
    href: '/cybersecurity/',
    hrefLabel: 'Open the cybersecurity hub',
    detail:
      'The ELSxGlobal bookmark maps the same shipped desks. There is no pentest catalog SKU and no 24/7 SOC.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No security-ops catalog SKU',
    detail:
      'The plan registry has no SOC, pentest, VAPT, DDoS, Bot Management, or Zero Trust category. Checkout rejects ids that are not published. This hub does not invent a detection-rate tariff or a 24/7 operations floor.',
  },
  {
    title: 'WAF is policy inventory',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) stores detect or block policy on /portal/cloud/waf. GET /api/cloud/waf returns that inventory. Live blocking waits for the adapter. Staff list stored policies on /admin/waf without publishing hits.`
      : 'WAF plans store policy inventory. Live blocking waits for the adapter.',
  },
  {
    title: 'Portal access is session and org IAM',
    detail:
      'Portal APIs confirm the signed-in user. Optional authenticator TOTP lives on /portal/profile. Organization roles are owner, operator, billing, and viewer at /portal/organization. Those roles never grant staff admin.',
  },
  {
    title: 'Incident work starts as a support ticket',
    detail:
      'Signed-in customers open /portal/support with a service id. A ticket is a staff thread. It does not mint a scrubbing network, a published attack graph, or a 24/7 operations floor.',
  },
  {
    title: 'Bot traffic maps to WAF policy and this website’s rate limits',
    detail:
      'There is no bot-score API and no customer CAPTCHA product. Saving a WAF policy does not score bots. Auth, REST, and storage on this website are rate-limited at the API gateway. That protects this control plane, not customer sites.',
  },
  {
    title: 'Onion hostname after staff record it',
    detail: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) stores privacy-ingress inventory on /portal/cloud/onion. Status starts pending_manual. The hostname appears only after staff record it. That mapping is not a Zero Trust access proxy.`
      : 'Onion inventory waits for staff. A recorded hostname is not a Zero Trust access proxy.',
  },
  {
    title: 'Action Gateway on irreversible mutations',
    detail:
      'Create, update, and delete on inventory desks go through Action Gateway. Critical deletes wait for two distinct staff approvals. A saved confirmation does not attach a live WAF adapter or open a SOC desk.',
  },
  {
    title: 'Staff hours are retainers',
    detail:
      'Support and DevOps retainers publish monthly hours from the plan registry. Buying a retainer does not staff a round-the-clock SOC, attach a live WAF adapter, or start a pentest.',
  },
];

const FAQS = [
  {
    question: 'What does this /vaulthost/security hub sell?',
    answer:
      'It maps shipped desks: WAF policy inventory, portal session and org IAM, incident tickets, bot-management honesty, onion hostname inventory, and retainers. Adjacent paid SKUs are waf-starter and onion-hosting-starter. There is no SOC, pentest, DDoS, or Zero Trust catalog SKU.',
  },
  {
    question: 'Does VaultHost run a 24/7 SOC or a managed WAF fleet?',
    answer:
      'Incident work is a support ticket with a service id. WAF plans store detect or block policy. Adapter status stays later. Hits and blocked counts stay unpublished. Support and DevOps retainers publish monthly hours. Those retainers are staff hours, not a round-the-clock SOC.',
  },
  {
    question: 'Where do I store WAF policy?',
    answer:
      'Buy waf-starter, sign in, and open /portal/cloud/waf. Saving detect or block mode does not attach live blocking until the adapter is live. Control-plane rate limits on this website are not customer-site WAF.',
  },
  {
    question: 'How do I report an incident?',
    answer:
      'Open /portal/support with the service id, what you observed, and when it started. The DDoS landing at /vaulthost/ddos describes that ticket path. A public lead on the contact page or POST /api/portal/contact is a conversation. It is not a SOC alert.',
  },
  {
    question: 'Is there a Bot Management or Zero Trust SKU?',
    answer:
      'No. Bot Management maps to WAF policy inventory and this website’s API gateway rate limits. Zero Trust maps to portal session, optional TOTP, and organization IAM. Neither product is a catalog SKU on this hub.',
  },
  {
    question: 'When does an onion hostname appear?',
    answer: ONION_STARTER
      ? `Buy ${ONION_STARTER.id}, sign in, and open /portal/cloud/onion. Status starts pending_manual. Staff record the hostname. The desk does not publish live reachability. An onion mapping is not a VPN replacement.`
      : 'Onion inventory waits for staff to record the hostname.',
  },
  {
    question: 'What do the adjacent catalog plans cost?',
    answer: ADJACENT_PLANS.length
      ? ADJACENT_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') + `. ${CATALOG_TAX_NOTE} Those SKUs sell policy or hostname inventory. A SOC is not claimed.`
      : `WAF and onion prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a SOC product.`,
  },
  {
    question: 'Is there a published detection rate or security SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a detection accuracy, a block rate, a threat volume, or a SOC response clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a WAF or SOC guarantee.`
      : 'This landing does not publish a detection accuracy or a SOC SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'What compliance wording does this hub use?',
    answer:
      'ISO 27001-aligned is the compliance phrase used here. A facility certification and a Type II audit report are not claimed. Payments use PCI-DSS compliant payment processing via Razorpay.',
  },
  {
    question: 'How do I ask for security work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function SecurityPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost Security"
        eyebrowIcon="shield"
        title={
          <>
            Shipped security desks.{' '}
            <span className="text-signal">No SOC or WAF fleet claimed.</span>
          </>
        }
        description="This VaultHost hub maps WAF policy inventory, portal session MFA and org IAM, incident tickets, bot-management honesty, and staff-recorded onion hostnames. There is no 24/7 SOC, no pentest SKU, and no live WAF fleet. ISO 27001-aligned is the compliance phrase used here. Payments use PCI-DSS compliant payment processing via Razorpay. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/waf/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open VaultWAF <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/support/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Portal support
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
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
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                Dedicated security landings
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                This hub stays at /vaulthost/security. Each landing below maps a shipped desk or a
                staff conversation. Child pages own the product detail.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {CHILD_LANDINGS.map((item) => (
              <PanelCard key={item.title} className="v4-panel h-full flex flex-col p-6">
                <ShieldCheck className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-text-secondary-v4">{item.detail}</p>
                <Link href={item.href} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                  {item.hrefLabel} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                What ships for VaultHost security today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in security-ops desk and no SOC SKU. This landing maps the paths
                that do exist.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 6 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 7 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                  <p className="text-text-secondary-v4">{item.detail}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no SOC, pentest, or DDoS plan id. Do not check out a security SKU that is not published.</li>
                <li>If you need WAF policy records, buy waf-starter and open /portal/cloud/waf after sign-in.</li>
                <li>Read adapter status on the WAF desk. Do not treat a saved policy as live blocking.</li>
                <li>Enroll an authenticator on the profile if you want a second factor on that session.</li>
                <li>Use organization membership or company seats if more than one person needs account access.</li>
                <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                <li>If you need an onion hostname, buy onion-hosting-starter and wait for staff to record it.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href="/portal/cloud/waf/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the WAF desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Control plane and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Auth, REST, and storage on this website are rate-limited at the API gateway. Excess
                requests receive 429. That is operator protection for this deployment. It is not
                customer-site WAF enforcement, not bot scoring, and not a scrubbing network.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility certification or a security datacenter.
              </p>
              <Link href="/vaulthost/legal/sla/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read the SLA <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the plan registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs sell WAF
              policy inventory, privacy-ingress mapping, or staff hours. They are not a SOC product.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {ADJACENT_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent inventory
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  This SKU is not a SOC product and does not publish live attack counts.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={plan.category === 'privacy' ? '/vaulthost/onion/' : '/vaulthost/waf/'}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    {plan.category === 'privacy' ? 'Onion landing' : 'WAF landing'}
                  </Link>
                </div>
              </PanelCard>
            ))}

            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not staff a 24/7 SOC or attach a live WAF
                  adapter.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer catalog
                  </Link>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a SOC product
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no SOC, pentest, or DDoS SKU on this page.</li>
                  <li>Buy waf-starter and store detect or block policy on the WAF desk.</li>
                  <li>Read adapter status before you assume a saved policy is live.</li>
                  <li>Enroll TOTP and invite org members if you need session and IAM controls.</li>
                  <li>Open portal support with the service id if a paid plan has an incident.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultWAF <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/zero-trust/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Session and org IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ddos/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Incident tickets <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/bot-management/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Bot Management honesty <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/onion/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Onion landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaulthost-security-hub-shipped-desks/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How this hub maps to shipped desks <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No SOC, pentest, VAPT, DDoS, Bot Management, or Zero Trust catalog SKU is published.</li>
                  <li>No live global WAF adapter, managed fleet, or scrubbing network.</li>
                  <li>No published rule hits, blocked-attack counts, detection accuracy, or threat volume.</li>
                  <li>Detect or block is stored intent. Saving a policy does not stop traffic.</li>
                  <li>No identity-proxy hostname, device-posture agent, or VPN-replacement fleet.</li>
                  <li>No bot-score API, customer CAPTCHA product, or live challenge fleet.</li>
                  <li>An onion hostname appears only after staff record it.</li>
                  <li>Control-plane rate limits on this website are not customer-site WAF.</li>
                  <li>A support ticket is a staff thread. It is not a SOC alert.</li>
                  <li>Retainers are staff hours. They do not staff a 24/7 operations floor.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  WAF desk cap: at most {MAX_POLICY_ROWS} policy rows. Onion desk cap: at most{' '}
                  {MAX_OPEN_MAPPINGS} open mapping. Those figures are inventory limits, not SOC
                  capacity.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
