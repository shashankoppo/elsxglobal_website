import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  KeyRound,
  Mail,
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

const EMAIL_PLANS = getActivePlans('email_hosting')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const ENTRY_PLAN = EMAIL_PLANS[0];
const GA_REGIONS = listGaDeployRegions();
const UPTIME_CLAIM = getClaim('uptime_sla');

const CHECKOUT_OS_LABELS = [
  'Ubuntu 22.04 LTS',
  'Ubuntu 24.04 LTS',
  'Debian 12 (Bookworm)',
  'AlmaLinux 9',
  'Windows Server 2022',
];

const CHECKOUT_STEPS = [
  {
    label: '1. Order a registry email SKU',
    detail:
      'Checkout accepts plan ids email-starter and email-business. Monthly and annual cycles come from the plan registry. Prices are INR for the plan, not a per-mailbox tariff. Tax follows buyer country at checkout.',
  },
  {
    label: '2. Record the host request',
    detail:
      'Checkout stores domain, optional hostname, an OS label, optional panel selection, optional SSH public key, and an India GA location id. Those fields are fulfillment labels. They do not create mailboxes by themselves.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail:
      'PCI-DSS compliant payment processing is via Razorpay. UPI and bank transfer stay available when checkout shows them. An unpaid order does not create a mailbox or a reachable mail host.',
  },
  {
    label: '4. Wait for fulfillment',
    detail:
      'After the order is claimed, a hosting_services row is written. Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff deliver credentials. Mailboxes wait until that delivery exists, because the mail action uses the stored panel username.',
  },
];

const MAILBOX_FACTS = [
  {
    title: 'Credentials first',
    detail:
      'The signed-in action create_email_account refuses the request until credentials for that service are delivered. An awaiting-credentials service cannot create a mailbox. Sample passwords are not invented on this landing.',
  },
  {
    title: 'Stored panel username and domain',
    detail:
      'The action reads the panel username saved on the service, plus the domain or hostname on that row. A service with no domain cannot host a mailbox. The local part is cleaned and joined to that domain.',
  },
  {
    title: 'Mail panel, then an account row',
    detail:
      'The configured mail adapter creates the mailbox on the panel. If the panel rejects the request, the account row is not written. On success, email_accounts stores local part, domain, optional forward address, and a quota field. Passwords are hashed and are not returned on list payloads.',
  },
  {
    title: 'Staff or the signed-in action',
    detail:
      'The signed-in /portal/email desk publishes a mailbox form after credentials are delivered and a domain is saved. Create and remove both talk to the configured panel adapter. Staff can also create mailboxes on the panel when they deliver the host. This landing is not a live global mail fleet.',
  },
];

const FAQS = [
  {
    question: 'Which email SKUs can I buy?',
    answer:
      EMAIL_PLANS.length > 0
        ? `${EMAIL_PLANS.map((plan) => `${plan.name} (plan id ${plan.id})`).join(' and ')} are the active email SKUs in the plan registry. Checkout rejects ids that are not in the registry. Starter, Business, Pro, and Enterprise per-mailbox ladders are not active catalog rows.`
        : 'Email SKUs come from the plan registry. Ask sales if the catalog rows are missing in this environment.',
  },
  {
    question: 'Is the listed price per mailbox?',
    answer:
      `No. Registry prices are monthly or annual plan prices in INR. ${CATALOG_TAX_NOTE} Catalog bullets such as 5 mailboxes or 25 mailboxes are labels on the SKU. They are not a per-user checkout meter.`,
  },
  {
    question: 'Does payment create mailboxes?',
    answer:
      'No. Payment creates the order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. Credentials appear after they are recorded. A paid order is not an instant mailbox pack.',
  },
  {
    question: 'When can a mailbox be created?',
    answer:
      'After credentials are delivered on the paid service. The mailbox form waits for that delivery because it uses the stored panel username. The service also needs a domain. Staff can create the mailbox when they deliver the host.',
  },
  {
    question: 'Are mailbox counts and storage figures live quotas?',
    answer:
      'Those strings are catalog copy on the registry rows. The signed-in mailbox action stores a quota on the email_accounts row. If the request omits a quota, the row defaults to 1024 MB. This landing does not claim the catalog gigabyte figures are applied on the mail panel automatically. Mailbox counts are not enforced as a hard cap on that action.',
  },
  {
    question: 'Who publishes MX, SPF, DKIM, and DMARC?',
    answer:
      'DNS records stay with the domain owner. Email Starter catalog copy includes DKIM, SPF, and DMARC guidance. This landing does not auto-write those records. Public mail flow starts after the domain points at the delivered host and the records are in place.',
  },
  {
    question: 'Does this page promise inbox delivery for platform mail?',
    answer:
      'No. Order notices and auth mail on this platform depend on SMTP being configured. This landing does not claim production mail delivery for those notices, and it does not claim a live outbound mail reputation score for customer mailboxes.',
  },
  {
    question: 'Which cities can I pick at checkout?',
    answer:
      'Self-serve checkout accepts Pune, Mumbai, and Delhi NCR. Dubai is advisory. Singapore, Eindhoven, and Chicago are roadmap quote-only. Those ids are not self-serve mail PoPs.',
  },
  {
    question: 'Is there a published mailbox uptime SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a mailbox availability credit clock, a spam-catch percentage, or a 5-minute DNS setup time. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a mailbox guarantee.`
      : 'This landing does not publish a mailbox availability credit clock, a spam-catch percentage, or a 5-minute DNS setup time. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for mail that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function EmailHostingPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost Email"
        eyebrowIcon="server"
        title={
          <>
            Catalog email SKUs.{' '}
            <span className="text-signal">INR checkout, then mailboxes after credentials.</span>
          </>
        }
        description="VaultHost sells Email Starter and Email Business from the plan registry. Checkout is INR. Tax follows the buyer billing country. India GA location ids are Pune, Mumbai, and Delhi NCR. After payment, a hosting service is created and staff deliver credentials until a node adapter is assigned. Mailboxes are created after that delivery, using the stored panel username. Lead reasons are data sovereignty, INR invoices, and local engineering support."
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
            Checkout Email Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=email"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Request a custom mail setup
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {EMAIL_PLANS.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active email plans in the registry</div>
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
                What ships for email today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Email is a catalog hosting family you can order, then a fulfillment record on the
                account. Mailboxes wait for credentials and a domain on that service. This landing
                is not a live global mail fleet claim.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Mail className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Two registry SKUs</h3>
                <p className="text-text-secondary-v4">
                  The plan registry publishes Email Starter as email-starter and Email Business as
                  email-business. Feature bullets on those rows are the customer-facing catalog.
                  Checkout rejects ids that are not in the registry. There is no four-tier
                  per-mailbox ladder in the catalog.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog labels, then delivery</h3>
                <p className="text-text-secondary-v4">
                  Mailbox counts, per-mailbox storage, webmail, IMAP, SMTP, spam filter, ActiveSync,
                  aliases, and DNS guidance are catalog bullets on the registry rows. The service
                  desk shows what fulfillment recorded. Named extra mailboxes go through staff or
                  sales.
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
                  fulfillment label. It is not a mail-cluster region or a looking-glass result.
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
                  credentials. Mailbox create waits for those credentials because it uses the stored
                  panel username.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  After the service exists, keep the service id and open Portal Support,{' '}
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a custom mail setup
                  is {CONTACT.email.sales}. Office cities live in the locations registry and are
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
              Price and feature bullets are read from the plan registry. {CATALOG_TAX_NOTE} Annual
              billing uses the registry annual monthly equivalent. Cycles on these SKUs are monthly
              and annual. Prices are for the plan, not per mailbox.
            </p>
          </ScrollReveal>

          {EMAIL_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {EMAIL_PLANS.map((plan) => (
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
                    Catalog bullets are labels on the registry row. Mailboxes are created after
                    credentials exist on the paid service.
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
                No active email plans are published in this environment. Ask sales before you treat
                a public price as current.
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
              Email SKUs use the same hosting checkout as other compute plans. The form collects a
              host request. Fulfillment applies it. Mailboxes are a later step.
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
                <li>Plan id email-starter or email-business, with monthly or annual billing.</li>
                <li>
                  Primary domain and an optional hostname. Mailbox addresses use the domain stored on
                  the service after fulfillment.
                </li>
                <li>
                  OS selection. Checkout offers {CHECKOUT_OS_LABELS.join(', ')}. The order stores the
                  chosen label. Staff or the adapter apply it when the host is saved.
                </li>
                <li>
                  Optional control-panel selection. Panel extras, when priced, are collected at
                  checkout. They are not an email add-on SKU on this page.
                </li>
                <li>
                  Optional SSH public key. Injection happens when fulfillment writes the host. A key
                  on the order is not proof the host is already reachable.
                </li>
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
              After payment: credentials, then mailboxes
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Email orders share the hosting service record used by other paid compute. Open
              /portal/service/ and the service id. Mailboxes wait until credentials are delivered.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {MAILBOX_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <p className="text-sm text-text-muted-v4 mt-8 text-center">
            The portal shows an address only after fulfillment records one. A mailbox needs a domain
            on that service and a delivered panel username. Until then, use the service desk and
            support.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/portal/email/" className="inline-flex items-center gap-2 text-sm text-signal">
              Portal mailbox desk <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/portal/service/" className="inline-flex items-center gap-2 text-sm text-signal">
              Portal services <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
              DNS records on this account <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/vaulthost/kb/create-mailbox-after-credentials/"
              className="inline-flex items-center gap-2 text-sm text-signal"
            >
              How to create a mailbox after credentials <ArrowRight className="h-4 w-4" />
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
                  <li>Confirm email-starter or email-business on this page. Price and features come from the plan registry.</li>
                  <li>Open checkout with that plan id. Choose monthly or annual, then an India GA city.</li>
                  <li>Enter the domain that will carry the mailboxes. Pay in INR plus GST. Keep the order id until the service row appears.</li>
                  <li>Open the portal service desk. Wait for staff or the adapter to deliver credentials and a panel username.</li>
                  <li>Ask staff to create the mailbox, or use the signed-in mailbox action after credentials exist.</li>
                  <li>Point MX and related DNS at the delivered host. Guidance on the Starter SKU is catalog copy. Records stay with the domain owner.</li>
                  <li>Ask sales if you need a setup outside the catalog or a quote-only city.</li>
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
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    DNS desk <ArrowRight className="h-4 w-4" />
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
                  <li>No instant mailbox pack from this page. Payment creates a service row. Staff deliver credentials.</li>
                  <li>No four-tier Starter, Business, Pro, or Enterprise per-mailbox catalog. Two active SKUs are published.</li>
                  <li>No per-mailbox checkout price. Registry prices are plan prices in INR. {CATALOG_TAX_CARD_NOTE}.</li>
                  <li>No unlimited mailboxes, no 50 GB default on every plan, and no 5-minute DNS instant setup clock.</li>
                  <li>The signed-in service desk shows a mailbox form after credentials are delivered and a domain is saved. Catalog mailbox counts stay labels.</li>
                  <li>No live global mail fleet, dedicated outbound address, legal-hold archive, or financial mailbox SLA.</li>
                  <li>No free migration clock and no zero-downtime cutover claim on this landing.</li>
                  <li>No claim that platform SMTP is already delivering order or auth mail.</li>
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
