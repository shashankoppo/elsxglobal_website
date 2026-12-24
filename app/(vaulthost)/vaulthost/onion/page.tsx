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
import {
  MAX_LIST_ROWS,
  MAX_OPEN_MAPPINGS,
  MAX_SERVICE_NAME,
  MIN_SERVICE_NAME,
} from '@/lib/onion/inventory';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const ONION_STARTER = getPlan('onion-hosting-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const ONION_PLANS = [ONION_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Signed-in onion desk and API',
    detail:
      'GET and POST /api/cloud/onion require a signed-in session. After sign-in, /portal/cloud/onion lists this account’s requests. Anonymous visitors cannot read or write a mapping. Empty lists stay empty. A failed load is not a live hidden-service fleet with zero circuits.',
  },
  {
    title: 'Label and optional target, stored as inventory',
    detail: `A request records a service label of ${MIN_SERVICE_NAME}–${MAX_SERVICE_NAME} characters and an optional target service UUID. Status starts pending_manual. Customers cannot submit a hostname. The desk does not generate a .onion address from the browser.`,
  },
  {
    title: `One open mapping, desk reads at most ${MAX_LIST_ROWS} rows`,
    detail: `Onion Hosting Starter stores at most ${MAX_OPEN_MAPPINGS} open mapping on the signed-in account. GET /api/cloud/onion lists at most ${MAX_LIST_ROWS} rows. That cap is inventory size. It is not a circuit budget, a request-volume ceiling, or a published reachability SLA.`,
  },
  {
    title: 'Hostname only after staff record it',
    detail:
      'A .onion hostname appears on the owning signed-in session only after staff record a valid v2 or v3 label. Until then the desk shows Hostname not recorded. Live reachability stays unpublished. Staff lists show the recorded hostname for fulfillment. This desk does not store hidden-service private keys.',
  },
  {
    title: 'Create checks entitlement',
    detail:
      'Filing a new request requires a signed-in account. Create checks entitlement before a row is stored. A 402 response points you to the privacy pricing category. Checkout for onion-hosting-starter is INR plus GST and asks you to confirm beta scope. A stored request is still inventory until staff record a hostname.',
  },
  {
    title: 'Customer disable is account inventory',
    detail:
      'Customers may update the label or target, and may disable a request. Disable does not tear down a hidden service. Hostname and live status stay staff-controlled. Customer create, update, and disable stay on the signed-in session. They do not wait for Action Gateway dual-control.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'One catalog SKU: onion-hosting-starter',
    detail: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) is the only privacy plan in the registry. Catalog bullets are one mapping, a portal console, and manual provision until a connector is online. A live hidden-service network and an anonymity SLA are not published.`
      : 'The plan registry publishes one privacy SKU. A live hidden-service network is not published.',
  },
  {
    title: 'Staff record the hostname they provisioned',
    detail:
      'Staff open /admin/onion to list customer requests and paste the hostname they already provisioned. Active requires a valid .onion label. The staff desk does not generate addresses. Recording a hostname is not a live reachability probe.',
  },
  {
    title: 'Notice and mail after a staff write',
    detail:
      'When staff record, replace, fail, or disable a request, the owning account can receive a portal notice. Mail is attempted to that owner. If mail transport is unset, mail stays unavailable. Staff can retry the last customer mail. A notice is not a private key and not a live circuit.',
  },
  {
    title: 'Control URL probe is not a mapped hostname',
    detail:
      'The desk can probe a configured control URL. An answered probe does not map a hostname, operate a hidden-service network, or publish circuits. When the control URL is unset, requests stay pending until staff fulfill them.',
  },
  {
    title: 'Support tickets for fulfillment questions',
    detail:
      'Signed-in customers open /portal/support when a hostname is missing or a request needs review. A ticket does not mint a hidden-service address, publish live reachability, or open an anonymity product.',
  },
  {
    title: 'No live hidden-service fleet on this landing',
    detail:
      'This platform does not publish a live hidden-service network, circuit counts, or an anonymity SLA. Custom privacy-ingress work is a quoted retainer, not a second catalog SKU.',
  },
];

const FAQS = [
  {
    question: 'What does onion hosting sell today?',
    answer: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) sells staff-fulfilled privacy-ingress inventory. You sign in, open /portal/cloud/onion, and file a request. Status starts pending_manual. A hostname appears only after staff record it.`
      : 'The privacy SKU sells staff-fulfilled hostname inventory. Live reachability is not published.',
  },
  {
    question: 'Is there more than one onion SKU?',
    answer:
      'No. The plan registry publishes onion-hosting-starter only. Checkout rejects ids that are not in the registry. This landing does not invent a Pro onion pack, a free onion tier, or a public anonymity SKU.',
  },
  {
    question: 'Does buying the plan put a live hidden service online?',
    answer:
      'No. Checkout stores a paid order. You file a request on the signed-in desk. Status starts pending_manual. Staff record the hostname. The desk does not probe live reachability and does not operate a hidden-service network.',
  },
  {
    question: 'When do credentials or a hostname appear?',
    answer:
      'This product does not deliver SSH passwords or hidden-service private keys. A recorded .onion hostname appears on the owning signed-in session after staff record it. Other accounts cannot read that mapping. Staff lists omit secrets because this desk stores no private keys.',
  },
  {
    question: 'Which fields can I store?',
    answer: `A request stores a label of ${MIN_SERVICE_NAME} to ${MAX_SERVICE_NAME} characters and an optional target service UUID. Customers cannot submit a hostname. Names are labels on the signed-in account.`,
  },
  {
    question: 'Can staff see my onion requests?',
    answer:
      'Staff can list stored customer requests on /admin/onion. That desk records hostnames and legal status. It does not publish live reachability, circuit counts, or private keys. A staff list is not a 24/7 operations floor.',
  },
  {
    question: 'How is the onion plan billed?',
    answer: ONION_STARTER
      ? `${ONION_STARTER.name} (${ONION_STARTER.id}) is ${paiseToRupees(ONION_STARTER.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} PCI-DSS compliant payment processing via Razorpay. That SKU sells staff-fulfilled hostname inventory. It is not a live hidden-service fleet.`
      : `Onion prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Is there a published anonymity SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish an anonymity SLA, a circuit count, a reachability percentage, or a hidden-service availability figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not an onion guarantee.`
      : 'This landing does not publish an anonymity SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for privacy ingress that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultOnionPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Onion hosting"
        eyebrowIcon="lock"
        title={
          <>
            Hostname inventory.{' '}
            <span className="text-signal">Live reachability is not published.</span>
          </>
        }
        description="Onion hosting stores staff-fulfilled privacy-ingress requests on a signed-in VaultHost account. The catalog SKU is onion-hosting-starter from the plan registry. A .onion hostname appears only after staff record it. Live circuits, an anonymity SLA, and a hidden-service fleet stay unpublished. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=onion-hosting-starter&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Start with Onion Hosting Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/cloud/onion/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open the onion desk
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">onion-hosting-starter in the plan registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">pending_manual</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Status until staff record a hostname</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff hostname</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No generated address from this landing</div>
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
                What ships for onion hosting today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The signed-in desk is /portal/cloud/onion. The API is /api/cloud/onion. Both stay scoped
                to the account. A stored request is not a live hidden-service fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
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
              Customer desk: hostname inventory, not a live hidden-service network
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read request status on the desk before you treat a filed mapping as reachable. WAF policy
              lives on a separate desk. Zero Trust is session and org IAM, not an onion mapping.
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
                <li>Confirm onion-hosting-starter is the privacy plan id. Do not check out an onion SKU that is not published.</li>
                <li>Buy the plan in INR. {CATALOG_TAX_CARD_NOTE}. Confirm beta scope. Complete payment through Razorpay checkout.</li>
                <li>Sign in and open /portal/cloud/onion. File a request with a label and optional target service id.</li>
                <li>Wait while status stays pending_manual. Do not treat a stored request as a live hostname.</li>
                <li>After staff record a hostname, the owning session can read it on the desk. Live reachability stays unpublished.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent an anonymity SLA.</li>
              </ol>
              <Link href="/portal/cloud/onion/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the onion desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Staff fulfillment and ownership</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Staff record the hostname on /admin/onion after they provision the mapping. The customer
                API rejects a customer-supplied hostname. A recorded hostname is visible to the owning
                signed-in session. Staff lists omit secrets because this inventory does not store private keys.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a hidden-service datacenter.
              </p>
              <Link href="/vaulthost/security/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read the security hub <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Catalog rows from the plan registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} The privacy SKU sells
              staff-fulfilled hostname inventory. Retainers sell staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {ONION_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · hostname inventory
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
                  Catalog bullets are inventory labels. They are not a live hidden-service fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/cloud/onion/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Onion desk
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
                  Retainer hours are staff work. They do not generate a hostname or publish live reachability.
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
              Questions before you treat this as a live hidden-service network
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
                  <li>Confirm onion-hosting-starter is the only privacy plan on this page. Do not check out an id that is not in the registry.</li>
                  <li>Buy the onion plan, confirm beta scope, and open the onion desk after sign-in.</li>
                  <li>File a request. Wait for staff to record a hostname. Do not assume a stored row is reachable.</li>
                  <li>If a hostname is missing after payment, open portal support with the request id.</li>
                  <li>If you already have an account, keep the ticket id when you write to staff.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the request or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/cloud/onion/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Onion desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/security/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Security hub <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WAF policy inventory <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/zero-trust/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Session and org IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/onion-hostname-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How onion hosting records a hostname <ArrowRight className="h-4 w-4" />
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
                  <li>Only onion-hosting-starter is published. There is no free onion tier and no Pro onion pack.</li>
                  <li>No live hidden-service network, generated hostname, or anonymity SLA.</li>
                  <li>No published live reachability, circuit counts, or request volume.</li>
                  <li>A hostname appears only after staff record it on the owning account.</li>
                  <li>This desk does not deliver SSH passwords or hidden-service private keys.</li>
                  <li>Customer disable does not tear down a hidden service.</li>
                  <li>A support ticket is a staff thread. It is not a hostname generator.</li>
                  <li>Retainers are staff hours. They do not attach a live hidden-service process.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
