import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Handshake,
  Headphones,
  KeyRound,
  Receipt,
  Store,
  Users,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const RESELLER_PLAN = getPlan('reseller-hosting-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const RESELLER_PLANS = [RESELLER_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Office unlocks only after staff authorize',
    detail:
      'Apply at /partners. Staff review the application and create an active reseller row for a registered portal user. Buying reseller-hosting-starter writes a paid service row. It does not mint a reseller office. An unauthorized session on /portal/reseller or /reseller sees an empty office, not a live partner fleet.',
  },
  {
    title: 'Signed-in office and session API',
    detail:
      'GET and POST /api/reseller/console require a signed-in session. After authorization, /portal/reseller and /reseller list this reseller’s customers, orders, services, catalog, ledger, keys, brand, storefront, and webhooks. Anonymous visitors cannot read another reseller’s ledger. Empty lists stay empty.',
  },
  {
    title: 'Storefront is a branded list-price catalog',
    detail:
      'An authorized reseller can publish /r/[slug]. The public payload is company name, brand kit, and registry list prices. Checkout stays on VaultHost so GST invoices and claim_order_for_fulfillment stay intact. A slug storefront is not a custom domain and not merchant-of-record checkout.',
  },
  {
    title: 'Dual-track ledger, staff-recorded payouts',
    detail:
      'Commission payable and credit used stay separate. Commission accrues after atomic claim when settlement_mode is commission_payout, using the margin stored on that reseller row. Credit drawdown works only when settlement_mode is wholesale_invoice and remaining credit covers the order. Staff record GST/TDS payouts. Automatic bank transfer is not published.',
  },
  {
    title: 'Partner API needs keys and Idempotency-Key',
    detail:
      'Authorized resellers mint read, provision, or billing keys in the office. GET /api/v1/reseller reads the snapshot. POST mutations (invite, link_customer, order_create) require Idempotency-Key. Spend caps apply on order_create. The customer must already be a portal user and linked. Prices still come from the plan registry.',
  },
  {
    title: 'Brand kit is portal chrome, not a private host',
    detail:
      'Save an https logo, #RRGGBB color, support email, and tagline on the brand tab or /portal/partners/settings. Linked customers can see that kit through GET /api/portal/brand. Custom domain checkout and a private merchant-of-record addendum are not published on this landing.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'One catalog SKU: reseller-hosting-starter',
    detail: RESELLER_PLAN
      ? `${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) is the only reseller plan in the registry. Catalog bullets still mention client-account packs, nameserver work, a disk pool, and partner portal access. Those strings are registry copy. This landing does not publish a live reseller panel fleet.`
      : 'The plan registry publishes one reseller SKU. A live reseller panel fleet is not published.',
  },
  {
    title: 'Staff fulfillment after payment',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Paying the reseller SKU writes a hosting_services row. It does not open /portal/reseller, publish nameservers, or create client accounts by itself.',
  },
  {
    title: 'Apply, then staff authorize',
    detail:
      'POST /api/partners/apply stores a pending application with jurisdiction tax identity. India reseller records require GSTIN. Staff review the application, then authorize the reseller as a separate action. The contact email must already belong to a portal user.',
  },
  {
    title: 'Adjacent desks: org IAM, partner settings, referrals',
    detail:
      'Agency seats live on /portal/organization. Partner collaboration settings live on /portal/partners/settings. Customer-to-customer referral codes live on /portal/referrals. Those desks are not a wholesale discount table and not a public commission rate.',
  },
  {
    title: 'Checkout attribution from a storefront slug',
    detail:
      'A buyer who checks out with a valid reseller slug can stamp sold_by_reseller_id after the server resolves an active slug. Attribution is not a private wholesale price. List prices stay the registry prices.',
  },
  {
    title: 'No public commission table on this landing',
    detail:
      'This platform does not publish a partner count, a public margin, a wholesale discount versus list, or an automatic payout rail. Margin and credit limits are set on the authorized reseller record. Staff hours are retainers.',
  },
];

const FAQS = [
  {
    question: 'What does the reseller landing sell today?',
    answer: RESELLER_PLAN
      ? `${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) sells a paid agency pack. Checkout writes a service row. The reseller office opens only after staff authorize an active reseller on a portal user. A storefront slug is optional after authorization.`
      : 'The reseller SKU sells a staff-fulfilled agency pack. The office opens after staff authorize the reseller.',
  },
  {
    question: 'Is there more than one reseller SKU?',
    answer:
      'No. The plan registry publishes reseller-hosting-starter only. Checkout rejects ids that are not in the registry. This landing does not invent a Pro reseller pack, a free partner tier, or a public wholesale SKU.',
  },
  {
    question: 'Does buying the plan unlock the reseller office?',
    answer:
      'No. Checkout stores a paid order. Fulfillment writes a service row. Default fulfillment is staff-managed. Staff authorize the reseller separately after the apply path. An unauthorized session does not list customers or a ledger.',
  },
  {
    question: 'Is there a published commission or wholesale discount?',
    answer:
      'No. This landing does not publish a commission rate, a partner count, or a wholesale discount. Margin lives on the authorized reseller record. The public storefront shows registry list prices. Referrals are a separate customer desk.',
  },
  {
    question: 'Can I sell on my own domain with my own checkout?',
    answer:
      'No. The shipped storefront is /r/[slug] on this platform. Checkout stays on VaultHost. Custom domain and merchant-of-record checkout are not published.',
  },
  {
    question: 'Can staff see reseller records?',
    answer:
      'Staff can list partner applications and reseller rows on the admin partner and billing desks. That is authorization and payout recording. It is not a 24/7 partner operations floor, and it does not publish a partner fleet count.',
  },
  {
    question: 'How is the reseller plan billed?',
    answer: RESELLER_PLAN
      ? `${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) is ${paiseToRupees(RESELLER_PLAN.price_monthly_paise)} per month. Tax at checkout follows the buyer billing country. Settlement stays INR. PCI-DSS compliant payment processing via Razorpay. That SKU sells a staff-fulfilled agency pack. It is not a live reseller panel fleet.`
      : 'Reseller prices come from the plan registry. Tax at checkout follows the buyer billing country. Settlement stays INR.',
  },
  {
    question: 'Is there a published partner SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a partner count, a payout time, a commission rate, or a reseller-specific uptime figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a reseller guarantee.`
      : 'This landing does not publish a partner SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for partner scope that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted partner setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultResellerPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Reseller"
        eyebrowIcon="globe"
        title={
          <>
            Authorized partner office.{' '}
            <span className="text-signal">No public commission table is published.</span>
          </>
        }
        description="Reseller Hosting Starter sells reseller-hosting-starter from the plan registry. The office, storefront slug, dual-track ledger, and partner API open after staff authorize an active reseller. Checkout stays on VaultHost at list prices. Custom-domain merchant-of-record checkout and automatic bank payouts are not published. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/partners/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Apply as a partner <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/reseller/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open the reseller office
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">reseller-hosting-starter in the plan registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff authorize</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Office opens after an active reseller row</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">List prices</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Storefront checkout stays on VaultHost</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Tax follows buyer country, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for reseller partners today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The paid plan id is reseller-hosting-starter. The office is /portal/reseller after staff
                authorize. A storefront slug is branded list-price inventory, not a private checkout host.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Handshake className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Receipt className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Users className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Store className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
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
              Partner path: authorized office, not a public wholesale fleet
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read authorization status before you treat a paid reseller SKU as an unlocked office.
              Organization IAM is agency seats. Referrals are a customer desk. Neither publishes a margin.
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
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Partner path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm reseller-hosting-starter is the reseller plan id. Do not check out a reseller SKU that is not published.</li>
                <li>Apply at /partners with jurisdiction tax identity. India accounts need GSTIN.</li>
                <li>Wait for staff to authorize an active reseller on a registered portal user. Checkout of the SKU does not skip that step.</li>
                <li>Sign in and open /portal/reseller. Link customers, then create orders at registry list prices.</li>
                <li>Optional: save a storefront slug. Share /r/[slug]. Checkout still runs on VaultHost.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a commission rate.</li>
              </ol>
              <Link href="/partners/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Apply as a partner <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Staff authorization and payouts</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Staff review partner applications and create the reseller row. They set settlement mode,
                credit limits, and the margin on that record. Payouts are staff-recorded with GST and TDS
                fields. Recording a payout does not send a bank transfer.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a reseller datacenter or a partner headcount.
              </p>
              <Link href="/vaulthost/partner-api/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Partner API notes <ArrowRight className="h-3.5 w-3.5" />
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
              Prices are read from the plan registry. Tax at checkout follows the buyer billing country.
              Settlement stays INR. The reseller SKU sells a staff-fulfilled agency pack. Retainers sell
              staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {RESELLER_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff-fulfilled agency pack
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle, tax follows buyer country</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <p className="text-xs text-text-muted-v4 mt-6">
                  Registry bullets still list client-account packs, nameserver work, a disk pool, and
                  partner portal access. Those strings are catalog copy. This landing does not publish
                  them as a live reseller panel fleet. Office access follows staff authorization.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/reseller/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Reseller office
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
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry, tax follows buyer country</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not publish a commission rate or unlock a reseller office.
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
              Questions before you treat this as a public wholesale program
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
                  <li>Confirm reseller-hosting-starter is the only reseller plan on this page. Do not check out an id that is not in the registry.</li>
                  <li>Apply at /partners if you want an office. Buying the SKU does not skip staff authorization.</li>
                  <li>After staff authorize, open /portal/reseller. Link customers before order_create.</li>
                  <li>If you publish a storefront, share /r/[slug]. Do not assume a custom domain or a private checkout host.</li>
                  <li>Read commission payable and credit used as separate numbers. Staff record payouts.</li>
                  <li>Agency seats are /portal/organization. Customer referrals are /portal/referrals.</li>
                  <li>Keep {CONTACT.email.support} and the application or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Reseller office <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/partners/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Partner apply <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/partners/settings/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Partner settings <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/organization/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Organization IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/referrals/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Referrals <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/partner-api/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Partner API <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/reseller-office-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How the reseller office is authorized <ArrowRight className="h-4 w-4" />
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
                  <li>Only reseller-hosting-starter is published. There is no free reseller tier and no Pro reseller pack.</li>
                  <li>Buying the SKU does not unlock the reseller office.</li>
                  <li>No public commission rate, partner count, or wholesale discount table.</li>
                  <li>No custom-domain storefront and no merchant-of-record checkout.</li>
                  <li>No automatic bank transfer. Staff record payouts.</li>
                  <li>No per-SKU wholesale price overrides. List prices stay on the registry.</li>
                  <li>Referrals and org IAM are adjacent desks. They are not a reseller margin.</li>
                  <li>Retainers are staff hours. They do not authorize a reseller office.</li>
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
