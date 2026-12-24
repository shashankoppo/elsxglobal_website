import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  Lock,
  Shield,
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
import { MAX_POLICY_ROWS } from '@/lib/waf/inventory';

const WAF_STARTER = getPlan('waf-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const WAF_PLANS = [WAF_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const WAF_FACTS = [
  {
    title: 'Signed-in WAF desk',
    detail:
      'GET and POST /api/cloud/waf require a signed-in session. After sign-in, /portal/cloud/waf lists this account’s policies. Anonymous visitors cannot read or write policy. Empty lists stay empty.',
  },
  {
    title: 'Detect or block, stored as inventory',
    detail:
      'A policy records a name, detect or block mode, owasp_core ruleset metadata, and an optional hostname. Saving a row does not attach a live firewall, count hits, or report blocked attacks. The desk reports adapter status later until the edge connector is real.',
  },
  {
    title: `Up to ${MAX_POLICY_ROWS} policy rows`,
    detail: `The desk stores at most ${MAX_POLICY_ROWS} policy rows for the signed-in account. That cap is inventory size. It is not a bot-score budget, a challenge rate, or a published traffic ceiling.`,
  },
  {
    title: 'Hits and blocked counts stay unpublished',
    detail:
      'Policy rows return hits and blocked as unpublished. Analytics, metrics, hits, and attacks queries on the WAF API return that a live adapter is not attached. This landing does not invent a detection accuracy, a false-positive rate, or a signature count.',
  },
  {
    title: 'No Bot Management desk on the cloud hub',
    detail:
      'The portal cloud hub lists storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, onion mappings, and the AI Gateway. There is no Bot Management desk, no challenge console, and no bot-score dashboard on that hub.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No Bot Management catalog SKU',
    detail:
      'The plan registry has no bot-management category and no VaultBot plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free bot tier, a Pro bot pack, or a custom signature retainer as a catalog SKU.',
  },
  {
    title: 'WAF stores policy, not bot enforcement',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) sells WAF policy inventory on /portal/cloud/waf. Catalog bullets are policy console, OWASP Core ruleset metadata, detect or block mode, and a mirror to the security-rules table. Live blocking and a bot fleet are not published.`
      : 'WAF plans sell policy inventory. Live blocking and a bot fleet are not published.',
  },
  {
    title: 'This website has control-plane rate limits',
    detail:
      'The API gateway rate-limits auth, REST, and storage on this deployment and returns 429 when a client exceeds the zone. That protects the control plane. It is not customer-site bot scoring, not a JavaScript challenge, and not a CAPTCHA product.',
  },
  {
    title: 'Staff security-rules dump is not a bot console',
    detail:
      'Admin Security reads /api/cloud/security for the signed-in staff session. That dump is account rule records. It is not a fleet-wide bot console, not live edge enforcement, and not a customer Bot Management desk.',
  },
  {
    title: 'Support tickets for traffic questions',
    detail:
      'Signed-in customers open /portal/support when they need a human on a paid service. A ticket does not mint a bot score, a challenge page, a crawler allowlist, or a published block rate. Incident posture lives on the DDoS landing.',
  },
  {
    title: 'No live bot-management plane',
    detail:
      'This platform does not run machine-learning bot fingerprinting, TLS fingerprint scoring, behavioral analysis, IP reputation blocking, invisible JavaScript challenges, or a customer CAPTCHA fallback. Custom protection work is a quoted retainer, not a catalog bot product.',
  },
];

const FAQS = [
  {
    question: 'Is there a Bot Management SKU I can buy?',
    answer:
      'No. The plan registry has no Bot Management category and no bot plan id. This landing does not sell detection, a challenge pack, or a free bot tier. Checkout rejects ids that are not published.',
  },
  {
    question: 'Can I store firewall intent today?',
    answer: WAF_STARTER
      ? `You can buy ${WAF_STARTER.id}, sign in, and create a WAF policy on /portal/cloud/waf. The desk stores detect or block intent and owasp_core metadata. Saving a policy does not score bots or stop traffic until a live adapter is attached.`
      : 'WAF plans store detect or block policy. Live blocking is not published.',
  },
  {
    question: 'Does the WAF desk manage bots, crawlers, or challenges?',
    answer:
      'No. The WAF desk stores policy names, detect or block mode, and ruleset metadata. It does not publish bot scores, crawler allowlists, JavaScript challenges, or CAPTCHA fallbacks. Adapter status on the desk stays later until the connector is real.',
  },
  {
    question: 'Does this website rate-limit requests?',
    answer:
      'Yes, for this deployment’s control plane. The API gateway rate-limits auth, REST, and storage and returns 429 when a client exceeds the zone. That is operator protection for this website. It is not a customer Bot Management product.',
  },
  {
    question: 'Is there a public bot API or challenge hostname?',
    answer:
      'No. There is no /portal/cloud/bot-management desk, no /api/cloud/bot-management route, and no public challenge hostname. The security-rules table can hold a labeled row. A stored label is not live detection.',
  },
  {
    question: 'Can staff review suspicious traffic for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a Bot Management desk, a challenge fleet, or a live bot plane.`
      : 'Staff hours are a quoted retainer. They do not open a Bot Management desk.',
  },
  {
    question: 'How is the adjacent WAF plan billed?',
    answer: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) is ${paiseToRupees(WAF_STARTER.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} That SKU sells WAF policy inventory. It is not a Bot Management product.`
      : `WAF prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a Bot Management SKU.`,
  },
  {
    question: 'Is there a published bot-detection SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a detection accuracy, a false-positive rate, a model-update clock, or a bot-block SLA. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a bot-management guarantee.`
      : 'This landing does not publish a detection accuracy or a bot-block SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for protection that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultBotManagementPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Bot Management"
        eyebrowIcon="shield"
        title={
          <>
            No bot SKU.{' '}
            <span className="text-signal">WAF policy and support tickets are the shipped paths.</span>
          </>
        }
        description="VaultHost does not sell a Bot Management catalog product and does not run a live bot-scoring, challenge, or CAPTCHA fleet. Firewall intent sits on the signed-in WAF desk as policy inventory. This website’s API gateway rate-limits the control plane. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/waf/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            WAF policy landing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/ddos/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Availability posture
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Bot Management plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Policy</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">WAF desk stores detect or block intent</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Adapter later</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No live bot or WAF enforcement published</div>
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
                What ships for Bot Management today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in Bot Management desk, no bot SKU, and no published challenge
                hostname. This landing maps the paths that do exist: WAF policy inventory,
                control-plane rate limits, portal support, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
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
              WAF desk: policy inventory, not a bot plane
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The customer desk is at /portal/cloud/waf. The API is /api/cloud/waf. Both stay
              scoped to the signed-in account. There is no /portal Bot Management desk on the cloud hub.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {WAF_FACTS.map((item) => (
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
                <li>Confirm there is no Bot Management plan id. Do not check out a bot SKU that is not published.</li>
                <li>If you need to store firewall intent, buy the WAF plan in INR. {CATALOG_TAX_CARD_NOTE}. Open the WAF desk after sign-in.</li>
                <li>Create a policy with detect or block mode and optional hostname. Read adapter status on the desk.</li>
                <li>Do not treat a saved policy as live bot blocking, a crawler allowlist, or a challenge page.</li>
                <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a bot score.</li>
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
                customer-site bot management, not a published attack graph, and not a challenge product.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a bot datacenter.
              </p>
              <Link href="/vaulthost/ddos/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read availability posture <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              Bot Management product. They sell WAF policy inventory or staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {WAF_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent WAF policy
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
                  Catalog bullets are policy inventory. They are not a live bot-management plane.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/waf/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    WAF landing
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
                  Retainer hours are staff work. They do not open a Bot Management desk, a challenge
                  fleet, or a live bot plane.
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

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as bot infrastructure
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no Bot Management SKU on this page. Do not check out a bot id that is not in the registry.</li>
                  <li>If you need to store firewall intent, buy the WAF plan and open the WAF desk after sign-in.</li>
                  <li>Read adapter status on that desk before you assume a saved policy is live.</li>
                  <li>If a paid service is under suspicious traffic, open portal support with the service id.</li>
                  <li>If you already have an account, keep the ticket id when you write to staff.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WAF landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/cloud/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WAF desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ddos/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Availability posture <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/bot-management-waf-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How Bot Management maps to WAF inventory <ArrowRight className="h-4 w-4" />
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
                  <li>No Bot Management SKU, detection tariff, or free bot tier is published.</li>
                  <li>No signed-in Bot Management desk, bot-score dashboard, or public challenge hostname.</li>
                  <li>No machine-learning fingerprinting, TLS fingerprint scoring, or behavioral analysis.</li>
                  <li>No customer JavaScript challenge, CAPTCHA fallback, or crawler allowlist product.</li>
                  <li>No published detection accuracy, false-positive rate, or signature count.</li>
                  <li>WAF policy inventory is not live blocking and not a bot fleet.</li>
                  <li>Control-plane rate limits on this website are not customer-site bot management.</li>
                  <li>A support ticket is a staff thread. It is not a bot pipeline.</li>
                  <li>Retainers are staff hours. They do not open a Bot Management desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
