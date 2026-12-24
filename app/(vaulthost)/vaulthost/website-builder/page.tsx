import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Globe,
  Headphones,
  KeyRound,
  Layers,
  Server,
  Shield,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const BUILDER_PLANS = getActivePlans('website_builder')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const PLAN = getPlan('website-builder-starter');
const BACKUP_PLAN = getPlan('backup-daily');
const ENTRY_PLAN = BUILDER_PLANS[0] ?? PLAN;
const GA_REGIONS = listGaDeployRegions();
const UPTIME_CLAIM = getClaim('uptime_sla');

const CHECKOUT_STEPS = [
  {
    label: '1. Order the registry builder SKU',
    detail:
      'Checkout accepts plan id website-builder-starter. Monthly and annual cycles come from the plan registry. Prices are INR. GST is added on the India billing profile.',
  },
  {
    label: '2. Record the origin domain',
    detail:
      'Website-builder checkout uses the origin / domain form. It stores the primary domain on the order. OS, panel, SSH key, and the India GA city picker are hidden on this category. Hidden defaults still travel with the order: Ubuntu 22.04, no panel, and location pune.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail:
      'PCI-DSS compliant payment processing is via Razorpay. UPI and bank transfer stay available when checkout shows them. An unpaid order does not create a published site.',
  },
  {
    label: '4. Wait for staff provision',
    detail:
      'After the order is claimed, a hosting_services row is written. Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff provision the site until the builder plane is generally available. The portal service desk then shows what was recorded.',
  },
];

const PORTAL_FACTS = [
  {
    title: 'Service identity',
    detail:
      'The signed-in service page lists plan name, hostname, status, billing cycle, location, OS template, and fulfillment mode. Hostname reads Assigned after staff delivery until a name is saved.',
  },
  {
    title: 'Credentials',
    detail:
      'Login and password appear after staff write them. An empty credential state means delivery is still pending. Sample passwords are not invented on this landing.',
  },
  {
    title: 'No signed-in builder desk',
    detail:
      'The portal cloud hub lists inventory desks for storage, databases, DNS, and related products. There is no website-builder editor, template gallery, or publish button on that hub. Staff place the published site until the builder plane is GA.',
  },
  {
    title: 'Domain, certificate, and support',
    detail:
      'Custom domain and SSL are catalog bullets on the registry row. DNS stays with the domain owner. A certificate is requested on the paid service after a hostname exists. Use Portal Support with the service id if the domain still needs attaching.',
  },
];

const FAQS = [
  {
    question: 'Which website-builder SKU can I buy?',
    answer: PLAN
      ? `${PLAN.name} (plan id ${PLAN.id}) is the active website-builder SKU in the plan registry. ${PLAN.short_description} Checkout rejects ids that are not in the registry. Starter, Business, and Pro builder ladders at invented rupee prices are not active catalog rows.`
      : 'Website-builder SKUs come from the plan registry. Ask sales if the catalog row is missing in this environment.',
  },
  {
    question: 'What do the catalog feature bullets mean?',
    answer:
      'The registry lists one published site, a template library, custom domain, SSL, and India support. Those strings are labels on the SKU. This landing does not publish a template count, a drag-and-drop editor, or a counted catalog of themes. Staff apply the labeled items when they provision the site.',
  },
  {
    question: 'Does payment open a live site editor?',
    answer:
      'Payment creates the order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. There is no signed-in builder plane on the portal today. A paid order is a staff fulfillment record until that plane is generally available.',
  },
  {
    question: 'Is there an AI site generator on this SKU?',
    answer:
      'The registry row does not list an AI copy product, an image generator, or a prompt-to-site clock. This landing sells the managed builder SKU and staff provision. It does not sell automatic layout generation.',
  },
  {
    question: 'Does this SKU include a store checkout?',
    answer:
      'The catalog features are one published site, a template library, custom domain, SSL, and India support. A product catalog, cart, inventory desk, and store payment gateways are outside this SKU. Ask sales if you need a quoted commerce setup.',
  },
  {
    question: 'How is it billed?',
    answer: PLAN
      ? `${paiseToRupees(PLAN.price_monthly_paise)} per month, or ${paiseToRupees(PLAN.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} An Indian GSTIN is optional for B2B invoices.`
      : `Price comes from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Which cities apply at checkout?',
    answer:
      'Self-serve compute checkout accepts Pune, Mumbai, and Delhi NCR. Website-builder checkout hides that city picker and still submits the default location id pune. Dubai is advisory. Singapore, Eindhoven, and Chicago are roadmap quote-only.',
  },
  {
    question: 'Is there a published website-builder uptime SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a builder TTFB, a template render time, or a financial credit clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a published-site guarantee.`
      : 'This landing does not publish a builder TTFB, a template render time, or a financial credit clock. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for a site setup that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function WebsiteBuilderPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost website builder"
        eyebrowIcon="server"
        title={
          <>
            Catalog builder SKU.{' '}
            <span className="text-signal">INR checkout, then staff provision.</span>
          </>
        }
        description="VaultHost sells Website Builder Starter from the plan registry. Checkout is INR. Tax follows the buyer billing country. After payment, a hosting service is created and staff provision the site until the builder plane is generally available. Catalog bullets are one published site, a template library, custom domain, SSL, and India support. Lead reasons are data sovereignty, INR invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={
              ENTRY_PLAN
                ? `/vaulthost/checkout/?plan=${ENTRY_PLAN.id}&billing=monthly`
                : '/vaulthost/pricing/'
            }
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout Website Builder Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=website-builder"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Request a custom site
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {BUILDER_PLANS.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active builder plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {ENTRY_PLAN ? paiseToRupees(ENTRY_PLAN.price_monthly_paise) : 'Registry'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Monthly list price. {CATALOG_TAX_CARD_NOTE}</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                Staff
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Provision until the builder plane is GA</div>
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
                What ships for website builder today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Website builder is a catalog SKU you can order, then a fulfillment record on the
                account. Staff provision the published site until the builder plane is GA. This
                landing describes that shipped path.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Layers className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">One registry SKU</h3>
                <p className="text-text-secondary-v4">
                  The plan registry publishes Website Builder Starter as website-builder-starter.
                  Feature bullets on that row are the customer-facing catalog. Checkout rejects ids
                  that are not in the registry. There is one active builder plan in the catalog.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Globe className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog labels, then delivery</h3>
                <p className="text-text-secondary-v4">
                  One published site, a template library, custom domain, SSL, and India support are
                  catalog bullets on the registry row. This landing does not invent a template count
                  or a public theme gallery. Named extra sites and custom layouts go through sales.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">India-first billing</h3>
                <p className="text-text-secondary-v4">
                  VaultHost is premium India-first hosting. Lead reasons are data sovereignty, INR
                  plus GST invoices, and local engineering support. PCI-DSS compliant payment
                  processing is via Razorpay. An Indian GSTIN is optional at checkout for B2B
                  invoices.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Origin domain at checkout</h3>
                <p className="text-text-secondary-v4">
                  This category uses the origin / domain checkout form. The order stores the primary
                  domain you type. The city picker is hidden, and fulfillment defaults the location
                  label to pune unless a later staff write changes it.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff until the builder plane is GA</h3>
                <p className="text-text-secondary-v4">
                  The registry short description records that this SKU is provisioned manually until
                  the builder plane is generally available. Default fulfillment mode is manual.
                  Staff deliver credentials and place the site. The portal marks that path as
                  Manual / staff delivery.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  After the service exists, keep the service id and open Portal Support,{' '}
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a custom site
                  setup is {CONTACT.email.sales}. Office cities live in the locations registry and
                  are separate from checkout labels.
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
              Catalog plan from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Price and feature bullets are read from the plan registry. {CATALOG_TAX_NOTE} Annual
              billing uses the registry annual monthly equivalent. Cycles on this SKU are monthly
              and annual.
            </p>
          </ScrollReveal>

          {BUILDER_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 max-w-3xl mx-auto gap-6">
              {BUILDER_PLANS.map((plan) => (
                <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                  <p className="text-xs uppercase tracking-wider text-signal font-mono">
                    plan id {plan.id} · {plan.maturity ?? 'ga'}
                    {plan.is_popular ? ' · popular' : ''}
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
                    Catalog bullets are labels on the registry row. The service desk shows what
                    fulfillment recorded after credentials are delivered.
                  </p>
                  <div className="mt-8 flex flex-col sm:flex-row gap-3">
                    <Link
                      href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                    >
                      Order monthly <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual`}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                    >
                      Order annual
                    </Link>
                  </div>
                </PanelCard>
              ))}
            </div>
          ) : (
            <PanelCard className="v4-panel p-6 max-w-3xl mx-auto">
              <p className="text-sm text-text-secondary-v4">
                No active website-builder plans are published in this environment. Ask sales before
                you treat a public price as current.
              </p>
            </PanelCard>
          )}
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What checkout records
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Website builder is a paid catalog SKU. Checkout collects an origin domain. Staff
              fulfillment applies it until the builder plane is GA.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {CHECKOUT_STEPS.map((item) => (
              <PanelCard key={item.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{item.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India GA locations</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                    <span className="block text-xs text-text-muted-v4 mt-0.5">{region.description}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 mt-4">
                Those ids are the self-serve compute checkout cities. Website-builder checkout hides
                the picker and still sends pune as the default location id. Dubai, Singapore,
                Eindhoven, and Chicago are quote-only. Location notes live on the data-centers
                landing.
              </p>
              <Link
                href="/vaulthost/data-centers/"
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Location landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Fields on the order</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>Plan id website-builder-starter, with monthly or annual billing.</li>
                <li>Primary domain. That string is a fulfillment label. It does not publish the site by itself.</li>
                <li>
                  Hidden defaults still submit with the order: OS ubuntu-22.04, panel none, and
                  location pune. Staff use those labels when they provision the service.
                </li>
                <li>Billing country is a separate GST or export profile. GST is included on India profiles.</li>
                <li>
                  The add-on URL /vaulthost/addons/website-builder sells the same registry SKU.
                  There is no second builder price list.
                </li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              After payment: portal service desk
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Website-builder orders share the hosting service record used by other paid catalog
              SKUs. Open /portal/service/ and the service id. The desk shows what fulfillment
              recorded.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PORTAL_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <p className="text-sm text-text-muted-v4 mt-8 text-center">
            The portal shows an address only after fulfillment records one. Until then, use the
            service desk and support.
            {BACKUP_PLAN
              ? ` ${BACKUP_PLAN.name} (${BACKUP_PLAN.id}) is a separate catalog SKU for daily snapshots.`
              : ''}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/vaulthost/addons/website-builder/" className="inline-flex items-center gap-2 text-sm text-signal">
              Builder add-on page <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/ssl/" className="inline-flex items-center gap-2 text-sm text-signal">
              Certificates on a paid service <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/open-website-builder-after-credentials/" className="inline-flex items-center gap-2 text-sm text-signal">
              How to open the builder service after credentials <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/" className="inline-flex items-center gap-2 text-sm text-signal">
              Knowledge base <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you order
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

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm website-builder-starter on this page. Price and features come from the plan registry.</li>
                  <li>Open checkout with that plan id. Choose monthly or annual, then enter the origin domain.</li>
                  <li>Pay in INR plus GST. Keep the order id until the service row appears.</li>
                  <li>Open the portal service desk. Wait for staff to deliver credentials.</li>
                  <li>Ask staff or Portal Support to attach the custom domain and certificate on that service.</li>
                  <li>Point DNS at the saved address after the hostname is recorded.</li>
                  <li>Ask sales if you need a setup outside the catalog, extra sites, or a quoted commerce stack.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={
                      ENTRY_PLAN
                        ? `/vaulthost/checkout/?plan=${ENTRY_PLAN.id}&billing=monthly`
                        : '/vaulthost/checkout/'
                    }
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Checkout <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/addons/website-builder/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Add-on page <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/wordpress/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WordPress catalog <ArrowRight className="h-4 w-4" />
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
                  <li>Payment creates a service row. Staff provision the site until the builder plane is GA.</li>
                  <li>One active builder SKU is published. Invented Starter, Business, and Pro builder prices are outside the catalog.</li>
                  <li>No published template count. The registry lists a template library as a catalog label.</li>
                  <li>No AI copy product, image generator, or prompt-to-site clock on this SKU.</li>
                  <li>No store cart, inventory desk, or store payment-gateway pack on this SKU.</li>
                  <li>No signed-in drag-and-drop editor on the portal cloud hub.</li>
                  <li>No catalog SSL SKU. Certificates are requested on a paid service after a hostname exists.</li>
                  <li>Website-builder checkout hides the India GA city picker. The order still defaults location to pune.</li>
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
