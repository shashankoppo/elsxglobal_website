import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Cpu,
  Headphones,
  KeyRound,
  MapPin,
  Server,
  Shield,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { getActivePlans, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const VPS_PLANS = getActivePlans('vps')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const GA_REGIONS = listGaDeployRegions();
const UPTIME_CLAIM = getClaim('uptime_sla');
const ENTRY_PLAN = VPS_PLANS[0];

const CHECKOUT_OS_LABELS = [
  'Ubuntu 22.04 LTS',
  'Ubuntu 24.04 LTS',
  'Debian 12 (Bookworm)',
  'AlmaLinux 9',
  'Windows Server 2022',
];

const CHECKOUT_STEPS = [
  {
    label: '1. Order a registry VPS SKU',
    detail:
      'Checkout accepts vps-nano, vps-standard, vps-pro, and vps-elite. Monthly and annual cycles come from the plan registry. Prices are INR. GST is added on the India billing profile.',
  },
  {
    label: '2. Record the host request',
    detail:
      'Checkout stores domain, optional hostname, an OS label, optional panel selection, optional SSH public key, and an India GA location id. Those fields are fulfillment labels. They do not boot a live image by themselves.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail:
      'PCI-DSS compliant payment processing is via Razorpay. UPI and bank transfer stay available when checkout shows them. An unpaid order does not create a reachable server.',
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
      'The signed-in service page lists plan name, hostname, status, billing cycle, location, OS template, plan size, and fulfillment mode. Hostname reads Assigned after staff delivery until a name is saved.',
  },
  {
    title: 'Credentials',
    detail:
      'Login and password appear after staff or an adapter write them. An empty credential state means delivery is still pending. Sample passwords are not invented on this landing.',
  },
  {
    title: 'Console and power',
    detail:
      'A browser console link appears only when a console URL is bound to the service. Power actions run only when the adapter reports they are live. Staff-managed rows stay on ticket follow-up.',
  },
  {
    title: 'Firewall, OS, and telemetry',
    detail:
      'The service desk keeps firewallLive false. OS reinstall is not live. Telemetry appears only when a hypervisor reports it. This landing does not draw port rules, image buttons, or fake CPU graphs.',
  },
];

const FAQS = [
  {
    question: 'Which VPS SKUs can I buy?',
    answer:
      VPS_PLANS.length > 0
        ? `The plan registry publishes ${VPS_PLANS.map((plan) => `${plan.name} (${plan.id})`).join(', ')}. Checkout rejects ids that are not in the registry. Ultra and Beast sizes are not active catalog rows.`
        : 'VPS SKUs come from the plan registry. Ask sales if the catalog rows are missing in this environment.',
  },
  {
    question: 'Does this page pick an OS and boot it live?',
    answer:
      'No. Checkout records an OS label from the hosting form. Staff or an adapter apply that label when the host is saved. This landing does not provision Ubuntu, Debian, AlmaLinux, or Windows images, and it does not offer a custom ISO upload.',
  },
  {
    question: 'When do I get access?',
    answer:
      'Payment creates the order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. Credentials, console URL, and IP fields appear after they are recorded. A paid order is not a 60-second live deploy.',
  },
  {
    question: 'Which cities can I pick at checkout?',
    answer:
      'Self-serve checkout accepts Pune, Mumbai, and Delhi NCR. Dubai is advisory. Singapore, Eindhoven, and Chicago are roadmap quote-only. Those ids are not self-serve VPS PoPs.',
  },
  {
    question: 'Is DDoS protection or a snapshot button included?',
    answer:
      'No catalog DDoS SKU is sold with these plans. There is no published scrubbing network. Incidents go to Portal Support with the service id. Snapshot and restore, when needed, follow staff or a live adapter. Daily Backup Retainer is a separate registry SKU.',
  },
  {
    question: 'Is there a published VPS network SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a VPS port speed, a metro ping, or a hardware-swap clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a VPS network guarantee.`
      : 'This landing does not publish a VPS port speed, a metro ping, or a hardware-swap clock. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for a size that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted size is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VpsHostingPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost VPS"
        eyebrowIcon="server"
        title={
          <>
            Catalog VPS sizes.{' '}
            <span className="text-signal">INR checkout, then staff fulfillment.</span>
          </>
        }
        description="VaultHost sells VPS from the plan registry. Checkout is INR. Tax follows the buyer billing country. India GA location ids are Pune, Mumbai, and Delhi NCR. After payment, a hosting service is created and staff deliver credentials until a node adapter is assigned. Lead reasons are data sovereignty, INR invoices, and local engineering support."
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
            Checkout a VPS plan <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=vps"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Request a custom size
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {VPS_PLANS.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active VPS plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {ENTRY_PLAN ? paiseToRupees(ENTRY_PLAN.price_monthly_paise) : 'Registry'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Entry monthly list price. {CATALOG_TAX_CARD_NOTE}</div>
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
                What ships for VPS today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                VPS is a catalog compute family you can order, then a fulfillment record on the
                account. Dedicated Metal is a separate SKU. Neither landing is a live hypervisor
                fleet claim.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Four registry SKUs</h3>
                <p className="text-text-secondary-v4">
                  The plan registry publishes Nano, Standard, Pro, and Elite. Feature bullets on
                  those rows are the customer-facing catalog: vCPU, RAM, NVMe storage, a bandwidth
                  label, static IPv4 as an add-on, and the portal desk after credentials. Checkout
                  rejects ids that are not in the registry.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Cpu className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog size, then delivery</h3>
                <p className="text-text-secondary-v4">
                  vCPU, RAM, disk, and bandwidth on the cards are catalog labels. This landing does
                  not name a CPU generation, a DIMM type, a port speed, or a public benchmark score.
                  Named hardware, extra disk, and a quote-only city go through sales.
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
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a custom size is{' '}
                  {CONTACT.email.sales}. Office cities live in the locations registry and are
                  separate from checkout ids.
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
              Catalog plans from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices and feature bullets are read from the plan registry. {CATALOG_TAX_NOTE} Annual
              billing uses the registry annual monthly equivalent. Cycles on these SKUs are monthly
              and annual.
            </p>
          </ScrollReveal>

          {VPS_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {VPS_PLANS.map((plan) => (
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
                No active VPS plans are published in this environment. Ask sales before you treat a
                public price as current.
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
              VPS uses the same hosting checkout as other compute plans. The form collects a host
              request. Fulfillment applies it.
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
                <li>A VPS plan id from the registry, with monthly or annual billing.</li>
                <li>Primary domain and an optional hostname. Hostname is stored on the service after fulfillment.</li>
                <li>
                  OS selection. Checkout offers {CHECKOUT_OS_LABELS.join(', ')}. The order stores the
                  chosen label. Staff or the adapter apply it when the host is saved.
                </li>
                <li>Optional control-panel selection. Panel extras, when priced, are collected at checkout. They are not a VPS add-on SKU on this page.</li>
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
              VPS orders share the hosting service record used by other paid compute. Open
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
            Static IPv4 is listed as an add-on. There is no dedicated-ip registry SKU. The portal
            shows an address only after fulfillment records one. SSH from your computer needs that
            saved address. Until then, use the service desk and support.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/vaulthost/addons/dedicated-ip/" className="inline-flex items-center gap-2 text-sm text-signal">
              Static IPv4 notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/" className="inline-flex items-center gap-2 text-sm text-signal">
              How to open a purchased VPS <ArrowRight className="h-4 w-4" />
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
                  <li>Confirm a VPS SKU on this page. Price and features come from the plan registry.</li>
                  <li>Open checkout with that plan id. Choose monthly or annual, then an India GA city.</li>
                  <li>Pay in INR plus GST. Keep the order id until the service row appears.</li>
                  <li>Open the portal service desk. Wait for staff or the adapter to deliver credentials.</li>
                  <li>Ask sales if you need a size outside the catalog, a static IPv4, or a quote-only city.</li>
                  <li>For offices and visit policy, use the locations registry. Meetings are by appointment.</li>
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
                  <Link href="/vaulthost/dedicated/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Dedicated Metal <ArrowRight className="h-4 w-4" />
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
                  <li>No live OS picker that boots an image from this page. Checkout stores a label. Fulfillment applies it.</li>
                  <li>No custom ISO upload, no Rocky or Alpine catalog on the checkout form, and no instant 60-second deploy.</li>
                  <li>No named CPU generation, DIMM type, port-speed, or IOPS figure published here.</li>
                  <li>No unlimited transfer tariff. Bandwidth figures on the cards are catalog labels from the registry.</li>
                  <li>No hourly VPS tariff on this landing. Registry cycles for these SKUs are monthly and annual.</li>
                  <li>No DDoS SKU, published scrubbing capacity, or mitigation-time claim. Incidents go to Portal Support with the service id.</li>
                  <li>No live firewall, OS reinstall, or snapshot buttons on the customer desk while those controls are not live.</li>
                  <li>No self-serve checkout for Dubai, Singapore, Eindhoven, or Chicago.</li>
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
