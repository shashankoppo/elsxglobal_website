import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { PARTNER_PROGRAMS } from '@/lib/partners/programs';
import { PartnerApplyForm } from '@/components/partners/apply-form';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const RESELLER_PLAN = getPlan('reseller-hosting-starter');
const OFFICES = listOffices();

const PATH_FACTS = [
  {
    title: 'Apply with tax identity',
    detail:
      'POST /api/partners/apply stores a pending application. India reseller records require GSTIN. Other jurisdictions need a local tax identity. Submitting the form does not open an office.',
  },
  {
    title: 'Staff review, then authorize',
    detail:
      'Staff review applications on the admin partner desk. Approving a record is not the same as authorizing a reseller. Staff create an active reseller on a registered portal user. The contact email must already belong to that user.',
  },
  {
    title: 'Buying the SKU does not unlock the office',
    detail:
      'reseller-hosting-starter writes a paid service row after checkout. Default fulfillment is staff-managed. An unauthorized session on /portal/reseller sees an empty office, not a live partner fleet.',
  },
  {
    title: 'Office opens after authorization',
    detail:
      'After staff authorize, /portal/reseller and GET /api/reseller/console list this reseller’s customers, orders, catalog, ledger, keys, brand, storefront, and webhooks. Empty lists stay empty.',
  },
  {
    title: 'Storefront is list-price inventory',
    detail:
      'An authorized reseller can publish /r/[slug]. The public payload is company name, brand kit, and registry list prices. Checkout stays on VaultHost. A slug is not a custom domain and not merchant-of-record checkout.',
  },
  {
    title: 'Ledger and staff-recorded payouts',
    detail:
      'Commission payable and credit used stay separate. Margin lives on the authorized reseller record. Staff record GST/TDS payouts. Automatic bank transfer is not published. This page does not print a commission rate.',
  },
];

const FAQS = [
  {
    question: 'Does applying here unlock a reseller office?',
    answer:
      'No. The form stores a pending application. Staff review it. Staff then authorize an active reseller on a registered portal user. Until that row exists, /portal/reseller does not list customers or a ledger.',
  },
  {
    question: 'Does buying reseller-hosting-starter skip authorization?',
    answer: RESELLER_PLAN
      ? `No. ${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) sells a staff-fulfilled agency pack. Checkout writes a service row. The office opens only after staff authorize the reseller.`
      : 'No. Checkout writes a paid service row. Staff authorize the reseller separately.',
  },
  {
    question: 'Is there a published commission or wholesale discount?',
    answer:
      'No. This page does not publish a commission rate, a partner count, or a wholesale discount. Margin lives on the authorized reseller record. The public storefront shows registry list prices. Referrals are a separate customer desk.',
  },
  {
    question: 'Can I sell on my own domain with my own checkout?',
    answer:
      'No. The shipped storefront is /r/[slug] on this platform. Checkout stays on VaultHost. Custom domain and merchant-of-record checkout are not published. Brand kit is portal chrome.',
  },
  {
    question: 'What do infrastructure and delivery applications do?',
    answer:
      'They store a pending application for staff review. Approving either record opens a signed-in operations desk for capacity notes and scoped work requests. It does not attach a public capacity marketplace or a payout rail. Infrastructure nodes stay on the staff registry. Staff hours for customers are retainers.',
  },
  {
    question: 'How is the reseller plan billed?',
    answer: RESELLER_PLAN
      ? `${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) is ${paiseToRupees(RESELLER_PLAN.price_monthly_paise)} per month. Tax at checkout follows the buyer billing country. Settlement stays INR. PCI-DSS compliant payment processing via Razorpay. That SKU does not mint a reseller office.`
      : 'Reseller prices come from the plan registry. Tax at checkout follows the buyer billing country. Settlement stays INR.',
  },
  {
    question: 'How do I ask for partner scope that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted partner setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function PartnersPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Partners"
        eyebrowIcon="globe"
        title={
          <>
            Apply, then staff authorize.{' '}
            <span className="text-signal">No public commission table is published.</span>
          </>
        }
        description="This page takes reseller, infrastructure, and delivery applications with jurisdiction tax identity. India reseller records need GSTIN. A reseller office, list-price storefront, and dual-track ledger open only after staff authorize an active reseller on a registered portal user. Buying reseller-hosting-starter does not skip that step. Checkout stays on VaultHost. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <a
            href="#apply"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Apply as a partner <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/vaulthost/reseller/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Reseller landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Apply</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Tax identity required</div>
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
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                Three application tracks. One staff review path.
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Program copy below is the catalog used by this form. Reseller office access still waits
                for staff authorization. Infrastructure and delivery applications do not publish a marketplace.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid gap-6 lg:grid-cols-3">
            {PARTNER_PROGRAMS.map((program) => (
              <PanelCard key={program.id} className="v4-panel p-6 space-y-4">
                <article id={program.id} className="space-y-4">
                  <h3 className="text-lg font-semibold text-text-primary-v4">{program.name}</h3>
                  <p className="text-sm text-text-secondary-v4">{program.summary}</p>
                  <p className="text-xs text-text-muted-v4">{program.audience}</p>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted-v4 mb-2">You bring</h4>
                    <ul className="space-y-1 text-sm text-text-secondary-v4">
                      {program.youBring.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted-v4 mb-2">What ships</h4>
                    <ul className="space-y-1 text-sm text-text-secondary-v4">
                      {program.weProvide.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-xs text-text-secondary-v4">
                    <strong className="text-text-primary-v4">Commercial. </strong>
                    {program.commercial}
                  </p>
                  <p className="text-xs text-text-secondary-v4">
                    <strong className="text-text-primary-v4">SLA. </strong>
                    {program.sla}
                  </p>
                  <p className="text-xs text-text-secondary-v4">
                    <strong className="text-text-primary-v4">Fulfillment. </strong>
                    {program.orchestration}
                  </p>
                </article>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Shipped reseller path after you apply
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read authorization status before you treat a paid reseller SKU as an unlocked office.
              Organization IAM is agency seats. Referrals are a customer desk. Neither publishes a margin.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PATH_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Catalog row from the plan registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. Tax at checkout follows the buyer billing country.
              Settlement stays INR. The reseller SKU sells a staff-fulfilled agency pack. It does not
              publish a wholesale price.
            </p>
          </ScrollReveal>
          {RESELLER_PLAN ? (
            <PanelCard className="v4-panel p-6 sm:p-8 max-w-3xl mx-auto">
              <p className="text-xs uppercase tracking-wider text-signal font-mono">
                plan id {RESELLER_PLAN.id} · {RESELLER_PLAN.maturity ?? 'ga'} · staff-fulfilled agency pack
              </p>
              <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{RESELLER_PLAN.name}</h3>
              <p className="text-sm text-text-secondary-v4 mt-2">{RESELLER_PLAN.short_description}</p>
              <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                <div>
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(RESELLER_PLAN.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle, tax follows buyer country</p>
                </div>
                <div>
                  <div className="text-xl font-semibold text-text-primary-v4">
                    {paiseToRupees(RESELLER_PLAN.price_annual_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                </div>
              </div>
              <p className="text-xs text-text-muted-v4 mt-6">
                Registry bullets still list client-account packs, nameserver work, a disk pool, and
                partner portal access. Those strings are catalog copy. This page does not publish them
                as a live reseller panel fleet. Office access follows staff authorization.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Link
                  href={`/vaulthost/checkout/?plan=${RESELLER_PLAN.id}&billing=monthly`}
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
          ) : (
            <p className="text-center text-sm text-text-secondary-v4">
              The plan registry publishes the reseller SKU. This page does not invent a price.
            </p>
          )}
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

      <div id="apply" className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">Apply</h2>
          <p className="text-sm text-text-secondary-v4 mb-6">
            Submit the program, company, contact email, and tax identity. Staff review the pending row.
            A signed-in portal user can also apply from /portal/partners and track pending, approved,
            authorized, or rejected states. The contact email must already be a portal user before staff
            can authorize a reseller.
          </p>
          <PanelCard className="v4-panel p-6">
            <PartnerApplyForm />
          </PanelCard>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <div>
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">Next steps</h2>
              <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                <li>Apply on this page with jurisdiction tax identity. India accounts need GSTIN.</li>
                <li>Create a portal account with the same contact email if you do not already have one.</li>
                <li>Wait for staff to review the application and authorize an active reseller. Buying reseller-hosting-starter does not skip that step.</li>
                <li>After authorization, open /portal/reseller. Link customers, then create orders at registry list prices.</li>
                <li>Optional: save a storefront slug. Share /r/[slug]. Checkout still runs on VaultHost.</li>
                <li>Agency seats are /portal/organization. Customer referrals are /portal/referrals. Partner brand settings are /portal/partners/settings.</li>
              </ol>
              <p className="mt-6 text-sm text-text-muted-v4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are office
                records. This page does not claim a reseller datacenter or a partner headcount.
              </p>
              <p className="mt-4 text-sm text-text-muted-v4">
                Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                {CONTACT.phone.secondary}
              </p>
              <div className="flex flex-wrap gap-4 mt-6">
                <Link href="/vaulthost/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Reseller landing <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/portal/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Reseller office <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/portal/partners/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Signed-in applications <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/partner-api/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Partner API notes <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/kb/partner-apply-staff-authorize/" className="inline-flex items-center gap-2 text-sm text-signal">
                  How partner apply works <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/terms/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Terms <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Contact sales <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this page</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>Applying stores a pending row. It does not unlock /portal/reseller.</li>
                <li>Buying reseller-hosting-starter does not unlock the reseller office.</li>
                <li>No public commission rate, partner count, or wholesale discount table.</li>
                <li>No custom-domain storefront and no merchant-of-record checkout.</li>
                <li>No automatic bank transfer. Staff record payouts.</li>
                <li>Infrastructure and delivery applications are staff-reviewed records, not a public marketplace.</li>
                <li>Referrals and org IAM are adjacent desks. They are not a reseller margin.</li>
                <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>
    </div>
  );
}
