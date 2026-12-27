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
  MessageSquare,
  Shield,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { MAX_POLICY_ROWS } from '@/lib/waf/inventory';

const WAF_STARTER = getPlan('waf-starter');
const ONION_STARTER = getPlan('onion-hosting-starter');
const DEVOPS_PLAN = getPlan('retainer-devops');
const WAF_PLANS = [WAF_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const ONION_PLANS = [ONION_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = getActivePlans('retainer');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const PAGE_PATH = '/services/cloud-devops/cybersecurity';
const CONTACT_API = '/api/portal/contact';
const WAF_PORTAL_PATH = '/portal/cloud/waf';
const WAF_API = '/api/cloud/waf';
const ONION_PORTAL_PATH = '/portal/cloud/onion';
const SUPPORT_PATH = '/portal/support';

const SHIPPED_PATHS = [
  {
    title: 'No penetration-testing catalog SKU',
    detail:
      'The plan registry has no pentest, SOC, or compliance-audit category. Checkout rejects ids that are not published. This services landing does not invent a CVE-report tariff, a 24-hour alert clock, or a counted engagement total.',
  },
  {
    title: 'VaultWAF is policy inventory',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) stores detect or block policy on ${WAF_PORTAL_PATH}. Catalog bullets are a policy console, OWASP Core ruleset metadata, and a mirror to the security-rules table. Hits and blocked counts stay unpublished. Live blocking waits for the adapter.`
      : 'WAF plans store policy inventory. Live blocking waits for the adapter.',
  },
  {
    title: 'Session, MFA, and organization IAM',
    detail:
      'Portal APIs confirm the signed-in user. Optional authenticator TOTP lives on /portal/profile. Organization roles are owner, operator, billing, and viewer at /portal/organization. Company seats are at /portal/company. Those roles never grant staff admin.',
  },
  {
    title: 'Incident work starts as a support ticket',
    detail: `Signed-in customers open ${SUPPORT_PATH} with a service id. A ticket is a staff thread. It does not mint a scrubbing network, a published attack graph, or a 24/7 operations floor. DDoS has no catalog SKU on this deployment.`,
  },
  {
    title: 'Staff hours are retainers',
    detail:
      'Support and DevOps retainers publish monthly hours from the plan registry. Catalog bullets list monthly staff hours. A retainer response clock is not published. Buying a retainer does not staff a round-the-clock SOC and does not run a pentest.',
  },
  {
    title: 'Onion hostname after staff records it',
    detail: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) stores privacy-ingress inventory on ${ONION_PORTAL_PATH}. Status starts pending_manual. An onion hostname appears only after staff record it. That mapping is not a SOC console and not a VPN replacement.`
      : 'Onion inventory waits for staff. A recorded hostname is not a SOC console.',
  },
  {
    title: 'Irreversible mutations use Action Gateway',
    detail:
      'WAF create, update, and delete go through Action Gateway. Mutations that need confirmation stay pending until they execute. Dual-control approvals and the audit log are staff and account records. They are not a customer SOC product.',
  },
  {
    title: 'This website rate-limits its own control plane',
    detail:
      'The API gateway rate-limits auth, REST, and storage on this deployment and returns 429 when a client exceeds the zone. That keeps this website reachable. It is not customer-site WAF blocking, not threat hunting, and not a staffed SOC.',
  },
];

const DESK_FACTS = [
  {
    title: 'Buy the WAF inventory SKU first',
    detail:
      'Choose waf-starter. Checkout is INR plus GST. A paid plan is required before policy creates. Catalog features are policy console, detect or block mode, and ruleset metadata. Adapter status stays later.',
  },
  {
    title: 'Sign in and open the WAF desk',
    detail: `GET and POST ${WAF_API} require a signed-in session. After checkout, open ${WAF_PORTAL_PATH}. Create a policy name, choose detect or block, and store owasp_core metadata. The desk accepts up to ${MAX_POLICY_ROWS} policies on the account.`,
  },
  {
    title: 'Read adapter status before you assume blocking',
    detail:
      'The desk states when no live WAF adapter is attached. Saving a policy does not count hits, does not publish a blocked-attack total, and does not attach live enforcement until that adapter is live.',
  },
  {
    title: 'Keep the service or ticket id for support',
    detail: `If a paid host or desk has an access or availability problem, open ${SUPPORT_PATH} with the service id, what you observed, and when it started. A ticket is a staff thread. It is not a 24/7 SOC alert.`,
  },
];

const NOT_SHIPPED = [
  {
    title: 'No 24/7 SOC or threat-hunting fleet',
    detail:
      'This landing does not sell round-the-clock monitoring, a staffed operations floor, phishing simulations, persistence testing, or a published critical-alert clock. Incident response is a support ticket on a paid service.',
  },
  {
    title: 'No third-party cloud posture audit product',
    detail:
      'This landing does not audit foreign cloud accounts, CIS benchmarks, or a named hyperscaler IAM graph. There is no pentest SKU, no mobile binary lab, and no red-team engagement card in the plan registry.',
  },
  {
    title: 'No invented detection rates or breach counts',
    detail:
      'This landing does not publish a counted pentest total, a vulnerability-found percentage, a client-breach count, or a detection-rate figure. Those numbers are not in the claims registry as security measurements.',
  },
  {
    title: 'No facility certification or Type II audit report',
    detail:
      'Compliance wording on this site is ISO 27001-aligned. A facility certification, a SOC 2 Type I or Type II audit report, and auditor-accepted pentest packets are not claimed here. Payments use PCI-DSS compliant payment processing via Razorpay.',
  },
];

const FAQS = [
  {
    question: 'Is there a cybersecurity or pentest SKU I can buy from this services page?',
    answer:
      'No. The plan registry has no pentest, SOC, or security-audit category. Adjacent paid SKUs are waf-starter for policy inventory and onion-hosting-starter for staff-recorded privacy ingress. Checkout rejects ids that are not published.',
  },
  {
    question: 'Does VaultHost run a 24/7 SOC for my workloads?',
    answer:
      'Incident work is a support ticket with a service id. Support and DevOps retainers publish monthly hours. A retainer response clock is not published. Those retainers are staff hours. They are not a round-the-clock SOC.',
  },
  {
    question: 'Where do I store WAF policy?',
    answer: `Buy waf-starter, sign in, and open ${WAF_PORTAL_PATH}. GET ${WAF_API} returns that account inventory. Saving detect or block mode does not attach live blocking until the adapter is live.`,
  },
  {
    question: 'How do I protect the portal account?',
    answer:
      'Sign in at /portal/login. Optional authenticator TOTP is on /portal/profile. Organization membership is at /portal/organization. Company seats are at /portal/company. That path is session and org IAM. It is not an identity-proxy hostname.',
  },
  {
    question: 'How do I report an incident?',
    answer: `Open ${SUPPORT_PATH} with the service id, what you observed, and when it started. After a host exists, that ticket is the staff thread. A public contact lead is a conversation. It is not a SOC alert.`,
  },
  {
    question: 'What do the adjacent catalog plans cost?',
    answer: [...WAF_PLANS, ...ONION_PLANS].length
      ? [...WAF_PLANS, ...ONION_PLANS]
          .map(
            (plan) =>
              `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
          )
          .join('. ') +
        `. ${CATALOG_TAX_CARD_NOTE}. Those SKUs sell policy or hostname inventory. A SOC is not claimed.`
      : `WAF and onion prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a SOC product.`,
  },
  {
    question: 'Can staff help with security work?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not staff a 24/7 SOC or start a pentest.`
      : 'Staff hours are a quoted retainer. They do not staff a 24/7 SOC.',
  },
  {
    question: 'Where are the VaultHost security landings?',
    answer:
      'WAF policy is at /vaulthost/waf. Zero Trust session, MFA, and org IAM are at /vaulthost/zero-trust. Incident tickets are at /vaulthost/ddos. The overview at /vaulthost/security uses ISO 27001-aligned wording. This services page is the ELSxGlobal bookmark for that conversation.',
  },
];

function PlanCard({
  plan,
  note,
}: {
  plan: NonNullable<ReturnType<typeof getPlan>>;
  note: string;
}) {
  const monthlyOnly = plan.available_billing_cycles?.length === 1 && plan.available_billing_cycles[0] === 'monthly';
  return (
    <PanelCard className="v4-panel p-6 sm:p-8">
      <p className="text-xs uppercase tracking-wider text-signal font-mono">
        plan id {plan.id} · {plan.maturity ?? 'ga'}
      </p>
      <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
      <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
      <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
        <div>
          <div className="text-3xl font-semibold text-text-primary-v4">
            {paiseToRupees(plan.price_monthly_paise)}
            <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
          </div>
          <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle · {CATALOG_TAX_CARD_NOTE}</p>
        </div>
        {!monthlyOnly ? (
          <div>
            <div className="text-xl font-semibold text-text-primary-v4">
              {paiseToRupees(plan.price_annual_paise)}
              <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
            </div>
            <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
          </div>
        ) : null}
      </div>
      {plan.retainer_hours_monthly ? (
        <p className="mt-4 text-sm text-text-secondary-v4">
          Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
        </p>
      ) : null}
      <ul className="mt-6 space-y-2">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
            <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-muted-v4 mt-4">{note}</p>
      <div className="mt-8 flex flex-col sm:flex-row gap-3">
        <Link
          href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
        >
          Order monthly <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/vaulthost/pricing/"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
        >
          Pricing catalog
        </Link>
      </div>
    </PanelCard>
  );
}

export default function CybersecurityPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Cybersecurity desks"
        title={
          <>
            WAF policy and incident tickets.{' '}
            <span className="text-signal">No 24/7 SOC SKU.</span>
          </>
        }
        description="ELSxGlobal does not sell a penetration-testing catalog product and does not staff a 24/7 SOC. VaultWAF stores detect or block policy on the signed-in desk. Adapter status stays later. Portal access uses a verified session, optional authenticator TOTP, and organization roles. Incidents go to Portal Support. Staff hours are retainers. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/contact/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Ask sales about security desks <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/waf/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            VaultWAF landing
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
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for security today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no pentest catalog SKU and no 24/7 SOC. This landing maps the paths that
                do exist: WAF policy inventory, session and org IAM, incident tickets, Action
                Gateway audit, onion hostname after staff, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index < 2 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index >= 5 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                  <p className="text-text-secondary-v4">{item.detail}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              WAF desk: buy inventory, then store policy
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign in after checkout and open the portal WAF desk. That is the shipped path.
              Adapter status stays later. Stored policy is not live blocking.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {DESK_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no pentest or SOC plan id. Do not check out a security SKU that is not published.</li>
                <li>Buy waf-starter if you need policy records. Checkout is INR plus GST.</li>
                <li>Open the portal WAF desk and store detect or block mode.</li>
                <li>Read adapter status before you assume live blocking.</li>
                <li>Enroll TOTP on the profile if you want a second factor on the portal session.</li>
                <li>Open Portal Support with the service id if a paid plan has an incident.</li>
              </ol>
              <Link href={`${WAF_PORTAL_PATH}/`} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the WAF desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India GA checkout and offices</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mt-4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are
                office records. Checkout location ids are fulfillment labels for hosting SKUs. This
                landing does not claim a counted SOC region map.
              </p>
              <Link href="/vaulthost/waf/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                VaultWAF landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What this services landing does not sell
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              A public cybersecurity page used to promise pentests, third-party cloud audits,
              compliance packets, and a 24/7 SOC. Those surfaces are not catalog products on this
              deployment.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_CARD_NOTE}. These SKUs sell
              WAF policy, onion hostname inventory, or staff hours. They are not a SOC product.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {WAF_PLANS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="This SKU is WAF policy inventory. Payment does not attach live blocking or publish hit counts."
              />
            ))}
            {ONION_PLANS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="This SKU stores privacy-ingress inventory. An onion hostname appears only after staff record it."
              />
            ))}
            {RETAINERS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="Retainer hours are staff work. They do not staff a 24/7 SOC or start a pentest."
              />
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
                  <li>Confirm there is no pentest or SOC SKU on this page. Do not check out a security id that is not in the registry.</li>
                  <li>Buy waf-starter and store detect or block policy on the portal desk.</li>
                  <li>Read adapter status before you assume live blocking.</li>
                  <li>Enroll TOTP and invite org members if you need session and IAM controls.</li>
                  <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Pricing catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultWAF landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/zero-trust/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Session, MFA, and org IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/cybersecurity-policy-tickets/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How this landing maps to shipped desks <ArrowRight className="h-4 w-4" />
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
                  <li>No pentest SKU, SOC tariff, or invented security fee is published.</li>
                  <li>No 24/7 monitoring, threat hunting, or published critical-alert clock.</li>
                  <li>No live WAF blocking until the adapter is attached.</li>
                  <li>No counted pentest total, detection rate, or client-breach count.</li>
                  <li>A contact lead is a conversation. It is not a SOC alert.</li>
                  <li>Control-plane rate limits protect this website. They are not a customer SOC.</li>
                  <li>Retainers are staff hours. They do not staff a 24/7 SOC.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {PAGE_PATH}.
                  The shipped purchase path is WAF policy inventory or a support retainer.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
