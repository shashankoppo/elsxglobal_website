import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Database,
  Headphones,
  KeyRound,
  MapPin,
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

const PLAN = getPlan('wordpress-managed');
const WP_PLANS = getActivePlans('wordpress')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const BACKUP_PLAN = getPlan('backup-daily');
const GA_REGIONS = listGaDeployRegions();
const UPTIME_CLAIM = getClaim('uptime_sla');
const ENTRY_PLAN = WP_PLANS[0] ?? PLAN;

const CHECKOUT_OS_LABELS = [
  'Ubuntu 22.04 LTS',
  'Ubuntu 24.04 LTS',
  'Debian 12 (Bookworm)',
  'AlmaLinux 9',
  'Windows Server 2022',
];

const CHECKOUT_STEPS = [
  {
    label: '1. Order the registry WordPress SKU',
    detail:
      'Checkout accepts plan id wordpress-managed. Monthly and annual cycles come from the plan registry. Prices are INR. GST is added on the India billing profile.',
  },
  {
    label: '2. Record the host request',
    detail:
      'Checkout stores domain, optional hostname, an OS label, optional panel selection, optional SSH public key, and an India GA location id. Those fields are fulfillment labels. They do not install WordPress by themselves.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail:
      'PCI-DSS compliant payment processing is via Razorpay. UPI and bank transfer stay available when checkout shows them. An unpaid order does not create a reachable site.',
  },
  {
    label: '4. Wait for fulfillment',
    detail:
      'After the order is claimed, a hosting_services row is written. Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff deliver credentials. The portal service desk then shows what was recorded.',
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
      'Login and password appear after staff or an adapter write them. An empty credential state means delivery is still pending. Sample passwords are not invented on this landing.',
  },
  {
    title: 'WordPress install after credentials',
    detail:
      'Portal → Deploy can queue a WordPress stack on a server you already own. The install runs over SSH only after credentials exist and an address is recorded. Otherwise the command is saved for you to run. The install does not finish the site wizard, add a certificate, or mark the hostname live.',
  },
  {
    title: 'Console, power, and certificates',
    detail:
      'A browser console link appears only when a console URL is bound to the service. Power actions run only when the adapter reports they are live. A domain certificate is requested against a paid service that already has a hostname. Staff issue it when the panel is not configured.',
  },
];

const FAQS = [
  {
    question: 'Which WordPress SKU can I buy?',
    answer: PLAN
      ? `${PLAN.name} (plan id ${PLAN.id}) is the active WordPress SKU in the plan registry. ${PLAN.short_description} Checkout rejects ids that are not in the registry. Starter, Business, Pro, and Agency WordPress sizes are not active catalog rows.`
      : 'WordPress SKUs come from the plan registry. Ask sales if the catalog row is missing in this environment.',
  },
  {
    question: 'Does payment install WordPress live?',
    answer:
      'No. Payment creates the order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. Credentials appear after they are recorded. A paid order is not an instant WordPress deploy.',
  },
  {
    question: 'When can I install WordPress from the portal?',
    answer:
      'Open Portal → Deploy after the service has delivered credentials. The catalog install targets the address recorded on that service. If SSH login is missing, the command is saved. The stack is a Debian-family install of a web server, PHP, a database, and WordPress files. Staff can install a different stack when they deliver the host.',
  },
  {
    question: 'Are staging, automated updates, daily backups, and malware scan live buttons?',
    answer:
      'Those strings are catalog copy on the wordpress-managed registry row. The service desk shows what fulfillment recorded. This landing does not publish a staging clone button, a visual-rollback updater, a malware cleaner, or a 30-day restore clock. Daily Backup Retainer is a separate registry SKU.',
  },
  {
    question: 'Is a CDN, WAF, or free certificate bundled with this plan?',
    answer:
      'No. CDN and WAF desks store policy inventory until an adapter is live. ssl-dv-starter is the paid certificate request SKU. Certificates are requested on a paid service after a hostname exists. The WordPress install does not add a WAF.',
  },
  {
    question: 'Which cities can I pick at checkout?',
    answer:
      'Self-serve checkout accepts Pune, Mumbai, and Delhi NCR. Dubai is advisory. Singapore, Eindhoven, and Chicago are roadmap quote-only. Those ids are not self-serve WordPress PoPs.',
  },
  {
    question: 'Is there a published WordPress uptime SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a WordPress TTFB, a request-per-second score, or a financial credit clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a WordPress site guarantee.`
      : 'This landing does not publish a WordPress TTFB, a request-per-second score, or a financial credit clock. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for a WordPress setup that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function WordPressHostingPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost WordPress"
        eyebrowIcon="server"
        title={
          <>
            Catalog WordPress SKU.{' '}
            <span className="text-signal">INR checkout, then staff fulfillment.</span>
          </>
        }
        description="VaultHost sells Managed WordPress from the plan registry. Checkout is INR. Tax follows the buyer billing country. India GA location ids are Pune, Mumbai, and Delhi NCR. After payment, a hosting service is created and staff deliver credentials until a node adapter is assigned. WordPress installs from the portal after those credentials exist. Lead reasons are data sovereignty, INR invoices, and local engineering support."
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
            Checkout Managed WordPress <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=wordpress"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Request a custom setup
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {WP_PLANS.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active WordPress plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {ENTRY_PLAN ? paiseToRupees(ENTRY_PLAN.price_monthly_paise) : 'Registry'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Monthly list price. {CATALOG_TAX_CARD_NOTE}</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {GA_REGIONS.length} GA
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">India self-serve checkout ids</div>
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
                What ships for WordPress today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                WordPress is a catalog hosting family you can order, then a fulfillment record on
                the account. After credentials, the portal can install WordPress on that server.
                This landing is not a live managed-WordPress fleet claim.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">One registry SKU</h3>
                <p className="text-text-secondary-v4">
                  The plan registry publishes Managed WordPress as wordpress-managed. Feature
                  bullets on that row are the customer-facing catalog. Checkout rejects ids that
                  are not in the registry. There is no four-tier WordPress ladder in the catalog.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog labels, then delivery</h3>
                <p className="text-text-secondary-v4">
                  Staging, automated updates, daily backups, malware scan, and priority support
                  are catalog bullets on the registry row. This landing does not name a cache
                  product, a PHP memory figure, a visit quota, or a public benchmark score. Named
                  stacks and extra sites go through sales.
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
                <MapPin className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">India GA checkout ids</h3>
                <p className="text-text-secondary-v4">
                  Self-serve checkout offers Pune, Mumbai, and Delhi NCR. The chosen id is stored as
                  the order server_location. Default when omitted is pune. That string is a
                  fulfillment label. It is not a looking-glass result or a facility rating.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff until an adapter is live</h3>
                <p className="text-text-secondary-v4">
                  Default fulfillment mode is manual. Auto mode still needs a healthy infrastructure
                  node. Until that adapter is assigned, staff provision the host and deliver
                  credentials. The portal marks that path as Manual / staff delivery.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  After the service exists, keep the service id and open Portal Support,{' '}
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a custom WordPress
                  setup is {CONTACT.email.sales}. Office cities live in the locations registry and
                  are separate from checkout ids.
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

          {WP_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 max-w-3xl mx-auto gap-6">
              {WP_PLANS.map((plan) => (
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
                No active WordPress plans are published in this environment. Ask sales before you
                treat a public price as current.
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
              WordPress uses the same hosting checkout as other compute plans. The form collects a
              host request. Fulfillment applies it.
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
                Dubai, Singapore, Eindhoven, and Chicago are rejected at self-serve checkout and
                routed to a quote. Location notes live on the data-centers landing.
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
                <li>Plan id wordpress-managed, with monthly or annual billing.</li>
                <li>Primary domain and an optional hostname. Hostname is stored on the service after fulfillment.</li>
                <li>
                  OS selection. Checkout offers {CHECKOUT_OS_LABELS.join(', ')}. The order stores the
                  chosen label. Staff or the adapter apply it when the host is saved. The portal
                  WordPress install command is written for a Debian-family host.
                </li>
                <li>Optional control-panel selection. Panel extras, when priced, are collected at checkout. They are not a WordPress add-on SKU on this page.</li>
                <li>Optional SSH public key. Injection happens when fulfillment writes the host. A key on the order is not proof the host is already reachable.</li>
                <li>India GA location id. Billing country is a separate GST or export profile.</li>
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
              WordPress orders share the hosting service record used by other paid compute. Open
              /portal/service/ and the service id. The desk shows what fulfillment recorded.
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
            The portal shows an address only after fulfillment records one. SSH and the WordPress
            install need that saved address. Until then, use the service desk and support.
            {BACKUP_PLAN
              ? ` ${BACKUP_PLAN.name} (${BACKUP_PLAN.id}) is a separate catalog SKU for daily snapshots.`
              : ''}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/portal/deploy/" className="inline-flex items-center gap-2 text-sm text-signal">
              Portal Deploy <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/ssl/" className="inline-flex items-center gap-2 text-sm text-signal">
              Certificates on a paid service <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/install-wordpress-after-credentials/" className="inline-flex items-center gap-2 text-sm text-signal">
              How to install WordPress after credentials <ArrowRight className="h-4 w-4" />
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
                  <li>Confirm wordpress-managed on this page. Price and features come from the plan registry.</li>
                  <li>Open checkout with that plan id. Choose monthly or annual, then an India GA city.</li>
                  <li>Pay in INR plus GST. Keep the order id until the service row appears.</li>
                  <li>Open the portal service desk. Wait for staff or the adapter to deliver credentials.</li>
                  <li>Install WordPress from Portal → Deploy, or ask staff to install it on that service.</li>
                  <li>Point DNS at the saved address, then request a certificate on the paid service.</li>
                  <li>Ask sales if you need a setup outside the catalog, a backup retainer, or a quote-only city.</li>
                  <li>A migration request is a staff conversation. Open the contact page with the service id once the host exists.</li>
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
                  <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VPS catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/compare/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Compare plans <ArrowRight className="h-4 w-4" />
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
                  <li>No instant WordPress deploy from this page. Payment creates a service row. Staff deliver credentials.</li>
                  <li>No four-tier Starter, Business, Pro, or Agency WordPress catalog. One active SKU is published.</li>
                  <li>No visit quota, PHP worker size, cache-hit time, or request-per-second figure published here.</li>
                  <li>No bundled CDN, WAF, malware cleaner, visual-rollback updater, or 1-click staging sandbox.</li>
                  <li>No free white-glove migration clock and no zero-downtime cutover claim on this landing.</li>
                  <li>No catalog SSL SKU. Certificates are requested on a paid service after a hostname exists.</li>
                  <li>No self-serve checkout for Dubai, Singapore, Eindhoven, or Chicago.</li>
                  <li>The portal WordPress install does not finish wp-admin setup and does not add a firewall.</li>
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
