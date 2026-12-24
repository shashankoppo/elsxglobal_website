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
  Mail,
  Server,
  Shield,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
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
const BUSINESS_PLAN = EMAIL_PLANS.find((plan) => plan.id === 'email-business');
const UPTIME_CLAIM = getClaim('uptime_sla');

const SHIPPED_PATHS = [
  {
    title: 'Buy an email SKU',
    detail:
      `Checkout accepts plan ids email-starter and email-business from the plan registry. The listed price is the plan price in INR. ${CATALOG_TAX_CARD_NOTE}. There is no routing SKU, no free routing tier, and no per-rule meter on this page.`,
  },
  {
    title: 'Wait for credentials and a domain',
    detail:
      'Payment creates an order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. A mailbox needs a domain on that service and delivered credentials, because create_email_account uses the stored panel username.',
  },
  {
    title: 'Create the mailbox, then optional forward',
    detail:
      'The signed-in mailbox action can store an optional forward address on the email_accounts row after the configured mail adapter accepts the request. The current service desk does not publish a forwarding form. Staff can set a forward when they create the mailbox.',
  },
  {
    title: 'Keep DNS with the domain owner',
    detail:
      'Public mail still depends on MX and related records. Email Starter catalog copy includes DKIM, SPF, and DMARC guidance. This landing does not auto-write those records. VaultDNS can store MX and TXT after a DNS plan is on the account. Registrar delegation is still required.',
  },
];

const WHAT_THIS_IS_NOT = [
  'This URL is not a signed-in email-routing desk. There is no rule table, catch-all console, or destination picker here.',
  'Checkout does not create forwarding rules. An unpaid or awaiting-credentials service cannot create a mailbox, so it cannot store a forward.',
  'Catalog bullets such as aliases and forwarders on Email Business are labels on the registry row. They are not an unlimited alias pack.',
  'A stored forward address is not proof the destination inbox received the message. Delivery depends on the mail panel, DNS, and the destination provider.',
  'VaultWorkers is a signed-in inventory desk for name, planned route, and source. Runtime is reported on that desk. This landing does not claim live email handlers, inbound script processing, or a database write on every message.',
  'Platform order notices and auth mail depend on SMTP being configured. This page does not claim production delivery for those notices.',
];

const FAQS = [
  {
    question: 'Can I buy email routing as its own product?',
    answer:
      'No. The plan registry has no email-routing SKU. Active email products are email-starter and email-business. A quoted setup outside that catalog goes through sales.',
  },
  {
    question: 'Does VaultHost offer unlimited custom addresses or catch-all rules?',
    answer:
      'No. Mailbox counts on the catalog rows are labels, not an unlimited pack. create_email_account does not enforce a hard mailbox cap, and this landing does not advertise unlimited addresses, catch-all rules, or a free routing tier.',
  },
  {
    question: 'Where does a forward actually get stored?',
    answer:
      'After credentials exist, the signed-in mailbox action can include an optional forward address. The configured mail adapter creates the mailbox first. If the panel rejects the request, the account row is not written. On success, email_accounts can store that forward address. The service desk does not currently show a mailbox or forward form.',
  },
  {
    question: 'Does every mail adapter apply the forward?',
    answer:
      'The action stores the optional address and asks the configured adapter to create the mailbox. Adapter behaviour is not identical. This landing does not claim every panel writes the same forward, a catch-all, or a multi-destination rule. Ask staff with the service id if a forward must exist on the delivered host.',
  },
  {
    question: 'Who publishes MX, SPF, DKIM, and DMARC?',
    answer:
      'DNS stays with the domain owner. This page does not auto-configure authentication records and does not claim forwarded mail will skip spam folders. Public mail flow starts after MX points at the delivered host and the records are in place.',
  },
  {
    question: 'Can workers process incoming mail?',
    answer:
      'No. VaultWorkers stores inventory on the signed-in account. Runtime is unavailable unless the adapter answers on that desk. This landing does not publish an email worker, an inbound handler, or a sample script that writes mail into a database.',
  },
  {
    question: 'Is there a published routing SLA?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a forwarding latency, a spam-catch percentage, or a mailbox credit clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a mail-routing guarantee.`
      : 'This landing does not publish a forwarding latency, a spam-catch percentage, or a mailbox credit clock. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for forwarding that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. Include the domain and the destination inbox. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function EmailRoutingPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost Email · Forwarding notes"
        eyebrowIcon="server"
        title={
          <>
            Domain mail still needs a mailbox.{' '}
            <span className="text-signal">Forwarding is a later staff or adapter step.</span>
          </>
        }
        description="This URL explains how custom-domain mail and optional forwards actually ship. VaultHost sells Email Starter and Email Business from the plan registry. There is no email-routing SKU, no unlimited alias pack, and no live inbound worker. Mailboxes wait for credentials and a domain. DNS stays with the domain owner. Lead reasons are data sovereignty, INR invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={
              ENTRY_PLAN
                ? `/vaulthost/checkout/?plan=${ENTRY_PLAN.id}&billing=monthly`
                : '/vaulthost/email/'
            }
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout Email Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/email/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Email SKUs and mailbox steps
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Routing SKUs in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {EMAIL_PLANS.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active email plans to buy</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {ENTRY_PLAN ? paiseToRupees(ENTRY_PLAN.price_monthly_paise) : 'Registry'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Starter monthly list. {CATALOG_TAX_CARD_NOTE}</div>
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
                What ships for forwarding today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Forwarding is not a separate product plane. It sits on a paid email service after
                credentials exist. This landing is written so a buyer can tell catalog copy from a
                live routing desk.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Mail className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Email SKUs, not routing SKUs</h3>
                <p className="text-text-secondary-v4">
                  The plan registry publishes Email Starter as email-starter and Email Business as
                  email-business. Feature bullets on those rows are the customer-facing catalog.
                  Checkout rejects ids that are not in the registry.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Optional forward after credentials</h3>
                <p className="text-text-secondary-v4">
                  create_email_account can accept a forward address once credentials and a domain
                  exist on the service. The mailbox row can store that address. Passwords are hashed
                  and are not returned on list payloads. The service desk does not currently show
                  the form.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Adapter, then a stored row</h3>
                <p className="text-text-secondary-v4">
                  The configured mail adapter creates the mailbox on the panel. If the panel rejects
                  the request, the account row is not written. A stored forward is inventory on that
                  row. It is not a promise that every destination inbox will accept the copy.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Globe className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">MX records stay with you</h3>
                <p className="text-text-secondary-v4">
                  VaultDNS can store MX and TXT records for the signed-in account after a DNS plan
                  is purchased. Public answers still need registrar delegation. Saving a record does
                  not create a mailbox and does not finish a mail cutover.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Catalog labels, not live quotas</h3>
                <p className="text-text-secondary-v4">
                  {BUSINESS_PLAN
                    ? `${BUSINESS_PLAN.name} lists ${BUSINESS_PLAN.features.join(', ')} as catalog copy.`
                    : 'Email Business catalog copy lives on the registry row.'}{' '}
                  Those strings are labels. This landing does not treat them as an unlimited alias
                  engine or a hard mailbox cap on create_email_account.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  After the service exists, keep the service id and open Portal Support,{' '}
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a custom mail or
                  forward setup is {CONTACT.email.sales}.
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
              Catalog plans you can actually order
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Price and feature bullets are read from the plan registry. {CATALOG_TAX_NOTE} Annual
              billing uses the registry annual monthly equivalent. There is no free routing tier and
              no routing Pro price on this page.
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
                    Catalog bullets are labels on the registry row. Mailboxes and any forward wait
                    until credentials exist on the paid service.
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
              The path that actually creates a forward
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              A destination inbox is useful only after a mailbox exists on a delivered host. These
              steps are the shipped sequence, not a seconds-long routing wizard.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {SHIPPED_PATHS.map((item) => (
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
              Limits on this landing
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-12">
            {WHAT_THIS_IS_NOT.map((item) => (
              <PanelCard key={item} className="v4-panel p-5">
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item}</p>
              </PanelCard>
            ))}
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
                  <li>Confirm email-starter or email-business. There is no routing plan id to paste into checkout.</li>
                  <li>Open checkout with that plan id. Choose monthly or annual, then an India GA city on the email landing.</li>
                  <li>Enter the domain that will carry the mailboxes. Pay in INR plus GST. Keep the order id.</li>
                  <li>Wait for staff or the adapter to deliver credentials and a panel username.</li>
                  <li>Ask staff to create the mailbox and any required forward, or use the signed-in mailbox action after credentials exist.</li>
                  <li>Point MX and related DNS at the delivered host. Records stay with the domain owner.</li>
                  <li>Ask sales if you need a setup outside the catalog, including a destination inbox VaultHost does not host.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/email/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Email landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    DNS desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/kb/create-mailbox-after-credentials/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Create a mailbox after credentials <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/email/titan/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Inbox access notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/email/workspace/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Team mailbox notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">What this page will not sell</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No free routing plan, no routing Pro SKU, and no enterprise routing contract on this URL.</li>
                  <li>No unlimited addresses, catch-all console, or instant forwarding rule.</li>
                  <li>No auto-written SPF or DKIM, and no spam-folder guarantee.</li>
                  <li>No live inbound worker, sample handler, or database insert on every message.</li>
                  <li>No claim that platform SMTP is already delivering order or auth mail.</li>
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
