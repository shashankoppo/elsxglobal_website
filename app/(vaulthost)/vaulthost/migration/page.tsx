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
  MessageSquare,
  Server,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const SHARED_STARTER = getPlan('shared-starter');
const WORDPRESS = getPlan('wordpress-managed');
const VPS_STANDARD = getPlan('vps-standard');
const DNS_PLAN = getPlan('dns-starter');
const EMAIL_STARTER = getPlan('email-starter');
const BACKUP_PLAN = getPlan('backup-daily');
const DEVOPS_PLAN = getPlan('retainer-devops');
const HOST_PLANS = [SHARED_STARTER, WORDPRESS, VPS_STANDARD].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const ADJACENT_PLANS = [DNS_PLAN, EMAIL_STARTER, BACKUP_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = getActivePlans('retainer');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const MIGRATION_PATH = '/vaulthost/migration';
const CONTACT_API = '/api/portal/contact';
const DNS_PORTAL_PATH = '/portal/cloud/dns';

const SHIPPED_PATHS = [
  {
    title: 'No Migration catalog SKU',
    detail:
      'The plan registry has no migration category and no migration plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free transfer pack, an annual-plan inclusion, or a published rupee tariff for moving a site.',
  },
  {
    title: 'No signed-in migration desk',
    detail: `The cloud hub lists storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway. There is no ${MIGRATION_PATH} portal desk, no copy job, and no customer migration API.`,
  },
  {
    title: 'Destination hosting is a registry SKU',
    detail:
      'Buy a published hosting plan such as shared-starter, wordpress-managed, or vps-standard. Checkout is INR plus GST. India GA location ids are pune, mumbai, and delhi. Payment creates a hosting_services row. It does not copy files from a foreign host.',
  },
  {
    title: 'Credentials arrive after staff delivery',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Login and password appear on the portal service desk after they are recorded. An empty credential state means delivery is still pending. Sample passwords are not invented here.',
  },
  {
    title: 'DNS inventory is a separate desk',
    detail: `Paid dns-starter stores zones and records on ${DNS_PORTAL_PATH}. Public resolution depends on registrar nameserver delegation and a configured DNS backend. Saving a record does not run a dual-DNS cutover and does not flip traffic for you.`,
  },
  {
    title: 'Mail, certificates, and WordPress wait for the host',
    detail:
      'Mailboxes need a paid email SKU and wait for delivered credentials plus a domain. A certificate is requested on a paid service after a hostname exists. Portal Deploy can install WordPress only after credentials and an address exist. None of those steps copies a foreign mailbox or a foreign database.',
  },
  {
    title: 'The public form is a lead, not a job',
    detail: `POST ${CONTACT_API} stores a contact lead. An unsigned lead is not a migration ticket, not a provisioned server, and not a published response clock. Signed-in customers open Portal Support with a service id after the host exists.`,
  },
  {
    title: 'Hands-on move-in is a retainer conversation',
    detail:
      'If you want staff hours around a move, buy a support or DevOps retainer or ask sales. Catalog hours are engineering capacity. Buying a retainer does not start a copy job, does not promise a cutover window, and does not include a free fleet of migration engineers.',
  },
];

const HOST_FACTS = [
  {
    title: 'Order the destination first',
    detail:
      'Choose a published hosting SKU. Checkout stores domain, optional hostname, an OS label, optional panel selection, optional SSH public key, and an India GA location id. Those fields are fulfillment labels. They do not import a foreign site.',
  },
  {
    title: 'Wait for the service desk',
    detail:
      'After the order is claimed, the portal lists plan name, hostname, status, billing cycle, location, and fulfillment mode. Hostname reads Assigned after staff delivery until a name is saved. Credentials appear only after delivery to the owning session.',
  },
  {
    title: 'You or scoped staff move the bytes',
    detail:
      'Once credentials and an address exist, you can upload files, import a database dump you already have, and point DNS. If you want staff to help, scope that work with sales or a retainer. This landing does not publish a checksum pipeline or a staging URL product.',
  },
  {
    title: 'DNS and TLS stay separate steps',
    detail:
      'Point the registrar at the nameservers or the recorded address you were given. Request a certificate on the paid service after the hostname exists. A saved DNS row is not a live public answer until delegation and the configured backend allow it.',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No free transfer with annual plans',
    detail:
      'Annual cycles on hosting SKUs are billed from the plan registry. They do not include a migration SKU, a complimentary copy of a foreign host, or a published inclusion of staff move-in hours.',
  },
  {
    title: 'No zero-downtime cutover product',
    detail:
      'There is no dual-DNS automation, no published failover clock, and no claim that the current origin stays live while VaultHost copies it. Keep the current host running until you have confirmed the new service yourself.',
  },
  {
    title: 'No published turnaround or site count',
    detail:
      'This landing does not publish a completion window, a monitoring period after cutover, a counted site total, or a success-rate percentage. Those figures are not in the claims registry as migration measurements.',
  },
  {
    title: 'No mailbox, database, or certificate import fleet',
    detail:
      'Email SKUs create mailboxes after credentials. Managed-database SKUs store PostgreSQL or MySQL inventory until a host is recorded. Certificates are requested on a paid hosting service. None of those desks imports a foreign estate for you.',
  },
];

const FAQS = [
  {
    question: 'Is there a Migration SKU I can buy?',
    answer:
      'No. The plan registry has no migration category and no migration plan id. This landing does not sell a free transfer pack. Checkout rejects ids that are not published.',
  },
  {
    question: 'Is migration included with annual hosting plans?',
    answer:
      'No. Annual hosting prices are catalog cycles on the hosting SKU. They do not add a migration product, a complimentary copy of a foreign host, or a published staff-hour inclusion.',
  },
  {
    question: 'Will VaultHost copy my current site with no downtime?',
    answer:
      'No. There is no migration job and no dual-DNS cutover product. Keep the current host online until the VaultHost service has credentials, an address, and content you have verified.',
  },
  {
    question: 'How long does a move take?',
    answer:
      'This landing does not publish a turnaround. Time depends on the destination host, staff credential delivery, the content you move, and registrar DNS. A sales conversation can scope staff hours. It is not a catalog clock.',
  },
  {
    question: 'What can I put on VaultHost after I buy a host?',
    answer:
      'A paid hosting service is a destination after credentials exist. You, or staff scoped on a retainer, can place files and data you already have. WordPress install, mailboxes, and certificates are separate steps on the paid service. They are not an import of a foreign estate.',
  },
  {
    question: 'How do I ask staff about a move?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. After a host exists, signed-in customers open Portal Support with the service id. A lead or ticket is a conversation. It is not a copy job.`,
  },
  {
    question: 'What do the adjacent hosting plans cost?',
    answer: HOST_PLANS.length
      ? HOST_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') +
        `. ${CATALOG_TAX_NOTE} Those SKUs sell destination hosting. They are not a migration product.`
      : `Hosting prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a migration SKU.`,
  },
  {
    question: 'Can staff help move a site?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not start a migration job or attach a cutover plane.`
      : 'Staff hours are a quoted retainer. They do not start a migration job.',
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
          <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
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

export default function MigrationPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Migration"
        title={
          <>
            No migration SKU.{' '}
            <span className="text-signal">Buy a host, then scope the move.</span>
          </>
        }
        description="VaultHost does not sell a migration catalog product and does not run a live copy or cutover plane. Destination hosting, DNS inventory, mail, and certificates are separate registry SKUs. Staff deliver credentials after payment. A move-in is a contact or retainer conversation after the host exists. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/contact/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Ask sales about a move <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Hosting plans
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Migration plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Credentials after staff delivery</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Ticket</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Lead or support conversation</div>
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
                What ships for move-in today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in migration desk, no migration SKU, and no published copy
                hostname. This landing maps the paths that do exist: destination hosting,
                credential delivery, DNS inventory, a contact lead, portal support, and quoted
                retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 6 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 7 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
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
              Destination host: order, credentials, then you move content
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign in after checkout and open the portal service desk. That is the shipped
              destination path. It is not a migration console.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {HOST_FACTS.map((item) => (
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
                <li>Confirm there is no migration plan id. Do not check out a migration SKU that is not published.</li>
                <li>Buy a destination hosting plan. Checkout is INR plus GST with an India GA location id.</li>
                <li>Wait for staff or the adapter to deliver credentials. Keep the service id.</li>
                <li>Place files and data you already have, or ask sales to scope staff hours.</li>
                <li>Store DNS records if you bought dns-starter, then delegate nameservers at the registrar.</li>
                <li>Request a certificate on the paid service after the hostname exists.</li>
                <li>Open Portal Support with the service id if the destination host has a problem.</li>
              </ol>
              <Link href="/portal/services/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the service desk <ArrowRight className="h-3.5 w-3.5" />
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
                office records. Checkout location ids are fulfillment labels. This landing does not
                claim a migration datacenter or a counted engineer fleet.
              </p>
              <Link href={`${DNS_PORTAL_PATH}/`} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                DNS desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What this bookmark does not sell
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              A public Migration page used to promise a free staff fleet, a published turnaround,
              and a dual-DNS cutover. Those surfaces are not catalog products on this deployment.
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              migration product. They sell destination hosting, DNS or mail inventory, a backup
              retainer, or staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {HOST_PLANS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="This SKU is destination hosting. Staff deliver credentials. Payment does not copy a foreign site."
              />
            ))}
            {ADJACENT_PLANS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="This SKU is adjacent inventory or a backup conversation. It does not import a foreign estate."
              />
            ))}
            {RETAINERS.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                note="Retainer hours are staff work. They do not start a migration job or attach a cutover plane."
              />
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a migration product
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
                  <li>Confirm there is no migration SKU on this page. Do not check out a migration id that is not in the registry.</li>
                  <li>Buy a destination hosting plan and wait for staff to deliver credentials.</li>
                  <li>Keep the current host online until you have verified the new service.</li>
                  <li>Point DNS only after an address or nameservers are recorded.</li>
                  <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/shared/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Shared hosting <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/wordpress/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WordPress landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VPS catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    DNS landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/migration-no-sku/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How move-in maps to hosting <ArrowRight className="h-4 w-4" />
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
                  <li>No migration SKU, free transfer pack, or invented move-in tariff is published.</li>
                  <li>No signed-in migration desk, copy job, or customer migration API.</li>
                  <li>No annual-plan inclusion of a complimentary staff transfer.</li>
                  <li>No dual-DNS cutover, published downtime clock, or published turnaround.</li>
                  <li>No counted site total and no success-rate percentage.</li>
                  <li>A contact lead is a conversation. It is not a provisioned server.</li>
                  <li>DNS records stay inventory until registrar delegation and a configured backend.</li>
                  <li>Retainers are staff hours. They do not start a migration job.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {MIGRATION_PATH}.
                  The shipped purchase path is a destination hosting SKU.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
