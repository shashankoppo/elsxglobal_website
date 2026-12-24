import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Clock,
  Headphones,
  Receipt,
  Ticket,
  Users,
  Wrench,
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

const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const BACKUP_PLAN = getPlan('backup-daily');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Signed-in hour desk',
    detail:
      'GET /api/portal/retainers requires a signed-in session and a user-scoped client. After sign-in, /portal/retainers lists this account’s hour ledgers: plan id, UTC month period, hours included, hours used, remaining, and status. Empty means no ledger on this account. Another account cannot read those rows.',
  },
  {
    title: 'Checkout writes billing inventory',
    detail:
      'Buying a retainer SKU creates a paid order. After the atomic claim, fulfillment writes a hosting_services row and tries to open the current UTC calendar-month ledger from the registry hour count. Default fulfillment is staff-managed. That service row is account inventory. It does not create a server, a chat channel, or a 24/7 operations floor.',
  },
  {
    title: 'Staff record the hours',
    detail:
      'Customers request work on /portal/support. Staff burn hours on the staff retainers desk. The portal desk shows included, used, and remaining. It does not list burn notes. A ticket is a staff thread. Opening a ticket does not burn hours by itself.',
  },
  {
    title: 'Ticket clocks are recorded, not marketed',
    detail:
      'A signed-in ticket can show when the first staff reply and the resolved time were recorded. Those timestamps are ops records. This landing does not publish a first-response SLA, a retainer response clock, or 24/7 coverage. Internal ops targets are not a customer guarantee.',
  },
  {
    title: 'Renewal does not refill the ledger',
    detail:
      'A paid renewal extends the service period. Fulfillment returns on that path before a new hour ledger is opened. The next UTC month is not auto-refilled by a customer cron. Staff can open or burn a current-period ledger when they record work. Unused remainder is not a cash refund.',
  },
  {
    title: 'No customer burn API',
    detail:
      'The platform does not ship a customer endpoint that spends hours. Only staff record burns. If payment succeeded and /portal/retainers is empty, keep the order id and write to support. An empty list is not a live hour bank with a zero balance.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'Three catalog SKUs',
    detail:
      'The plan registry publishes retainer-support-starter, retainer-support-pro, and retainer-devops. Catalog hours come from retainer_hours_monthly on those rows. backup-daily is a separate Daily Backup Retainer with its own landing. Checkout rejects ids that are not in the registry.',
  },
  {
    title: 'Staff fulfillment after payment',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff scope the engagement from the ticket. Paying the retainer does not attach a hypervisor, open a pipeline desk, or staff a night shift.',
  },
  {
    title: 'Support tickets for the work',
    detail:
      'Open /portal/support with the service id and the task. Staff hours are these retainers or a sales quote. A ticket does not invent a response clock and does not start a chat product.',
  },
  {
    title: 'Portal hours after a ledger exists',
    detail:
      'When fulfillment opens the current-month ledger, the signed-in desk shows remaining hours. Catalog hours are the included bank for that UTC month. They are not a promise that unused hours roll into the next month.',
  },
  {
    title: 'Registry bullets are labels',
    detail:
      'Catalog rows still mention chat channels, ticket clocks, architecture reviews, on-call labels, and pipeline ownership. Those strings are registry copy. This landing does not publish them as live capabilities. Quote the plan id and the monthly price. Do not treat a bullet as a staffed operations floor.',
  },
  {
    title: 'No 24/7 NOC on this landing',
    detail:
      'This platform does not publish a 24/7 NOC, a 24/7 SOC, on-call coverage, or a retainer-specific response SLA. Offices are listed from the locations registry. A wider engagement is a quoted sales conversation, not a fourth catalog SKU.',
  },
];

const FAQS = [
  {
    question: 'What do VaultHost retainers sell today?',
    answer:
      'Three monthly staff-hour SKUs from the plan registry. After paid fulfillment, the current UTC month ledger can appear on /portal/retainers. Staff burn hours. The SKUs do not sell a server, a chat channel, or a 24/7 operations floor.',
  },
  {
    question: 'Which retainer plans can I buy?',
    answer:
      'retainer-support-starter, retainer-support-pro, and retainer-devops. Checkout is monthly only for these ids. backup-daily is a different staff-scoped backup product. This landing does not invent a free hour pack or a fourth retainer SKU.',
  },
  {
    question: 'Does buying a retainer start a 24/7 desk?',
    answer:
      'No. Checkout stores a paid order. Fulfillment writes a service row and tries to open the current-month hour ledger. There is no 24/7 NOC, no night operations floor, and no published on-call product on this landing.',
  },
  {
    question: 'Where do remaining hours appear?',
    answer:
      'Sign in and open /portal/retainers. GET /api/portal/retainers returns this account’s ledgers only. Remaining is included minus used for that period. Empty means no ledger yet.',
  },
  {
    question: 'Who spends the hours?',
    answer:
      'Staff record burns after the work is scoped. Open /portal/support with the task. Customers cannot burn hours from the portal. Burn notes stay on the staff desk.',
  },
  {
    question: 'Do unused hours roll over or refund?',
    answer:
      'This landing does not publish rollover. Catalog copy on one SKU says unused hours do not roll over. Unused remainder is not a cash refund. A later month needs a current-period ledger after staff or a new paid fulfill opens it.',
  },
  {
    question: 'How are retainers billed?',
    answer: SUPPORT_STARTER && SUPPORT_PRO && DEVOPS_PLAN
      ? `${SUPPORT_STARTER.name} (${SUPPORT_STARTER.id}) is ${paiseToRupees(SUPPORT_STARTER.price_monthly_paise)} per month. ${SUPPORT_PRO.name} (${SUPPORT_PRO.id}) is ${paiseToRupees(SUPPORT_PRO.price_monthly_paise)} per month. ${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is ${paiseToRupees(DEVOPS_PLAN.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} PCI-DSS compliant payment processing via Razorpay.`
      : `Retainer prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Is there a published retainer response SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a first-response clock, an on-call window, or a retainer-specific uptime figure. Ticket pages can show recorded first-reply and resolved timestamps. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a retainer guarantee.`
      : 'This landing does not publish a retainer response SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for staff scope that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultRetainersPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Retainers"
        eyebrowIcon="activity"
        title={
          <>
            Staff-hour retainers from the plan registry.{' '}
            <span className="text-signal">No 24/7 operations floor is published.</span>
          </>
        }
        description="Support and DevOps retainers sell retainer-support-starter, retainer-support-pro, and retainer-devops. Checkout is INR plus GST on a monthly cycle. After paid fulfillment, remaining hours can appear on /portal/retainers. Staff burn hours. Catalog bullets that mention chat channels, ticket clocks, or on-call labels are registry copy. This landing does not publish a 24/7 NOC or a retainer response SLA. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=retainer-support-pro&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Start with Support Retainer Pro <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/retainers/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open retainer hours
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">3 SKUs</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Staff-hour plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff burn</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Hours recorded after the work</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Portal ledger</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Remaining hours after sign-in</div>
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
                What ships for retainers today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The paid plan ids are retainer-support-starter, retainer-support-pro, and
                retainer-devops. Hours are staff work. A paid retainer is not a 24/7 operations floor.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Receipt className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Wrench className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Clock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Users className="w-8 h-8 text-signal mb-4" /> : null}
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
              Account path: staff hours, not a night desk
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read the ledger and the support thread before you treat a paid retainer as on-call
              coverage. Daily Backup Retainer is a separate SKU.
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
                <li>Confirm the retainer plan id in the registry. Do not check out an id that is not published.</li>
                <li>Buy the plan in INR on a monthly cycle. {CATALOG_TAX_CARD_NOTE}. Complete payment through Razorpay checkout.</li>
                <li>Sign in and open /portal. Confirm the paid service row is on this account.</li>
                <li>Open /portal/retainers. Confirm a current-month ledger if fulfillment opened one.</li>
                <li>Open /portal/support with the task. Staff record hours after they do the work.</li>
                <li>Do not treat checkout as a 24/7 operations floor or as a published response clock.</li>
              </ol>
              <Link href="/portal/retainers/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open retainer hours <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Staff fulfillment and ownership</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Staff scope the work after payment. Default fulfillment stays staff-managed until a
                node adapter is assigned. Hours burn when staff record them. A renewal extends the
                service period. It does not, by itself, open the next month ledger. Credentials for a
                hosting service stay on that service after delivery. A retainer does not deliver SSH.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a 24/7 operations city.
              </p>
              <Link href="/portal/support/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Portal support <ArrowRight className="h-3.5 w-3.5" />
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs sell staff
              hours. Daily Backup Retainer is listed separately.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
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
                <p className="text-xs text-text-muted-v4 mt-6">
                  Registry bullets still list chat channels, ticket clocks, reviews, on-call labels, or
                  pipeline ownership. Those strings are catalog copy. This landing does not publish them
                  as live capabilities. Hours burn when staff record the work.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer hours
                  </Link>
                </div>
              </PanelCard>
            ))}

            {BACKUP_PLAN ? (
              <PanelCard className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {BACKUP_PLAN.id} · {BACKUP_PLAN.maturity ?? 'ga'} · staff-scoped backup
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{BACKUP_PLAN.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{BACKUP_PLAN.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(BACKUP_PLAN.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                <p className="text-xs text-text-muted-v4 mt-6">
                  Daily Backup Retainer is not a staff-hour SKU. Coverage and restore go through portal
                  support. A snapshot fleet is not published on that landing.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href="/vaulthost/backup/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Backup landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/support/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Portal support
                  </Link>
                </div>
              </PanelCard>
            ) : null}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a night desk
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
                  <li>Confirm the three retainer plan ids. Do not check out an id that is not in the registry.</li>
                  <li>Buy the monthly retainer and open the portal after sign-in.</li>
                  <li>Open /portal/retainers. Confirm a ledger if fulfillment opened one.</li>
                  <li>Open portal support with the task. Keep the ticket id and the service id.</li>
                  <li>Read remaining hours after staff record the work. Customers do not burn hours.</li>
                  <li>If you need backup coverage, use Daily Backup Retainer. That SKU is not a staff-hour bank.</li>
                  <li>Keep {CONTACT.email.support} and the ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainer hours <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/backup/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Backup retainer <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Pricing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/retainer-hour-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How retainer hours are recorded <ArrowRight className="h-4 w-4" />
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
                  <li>Only three staff-hour SKUs are published. There is no free hour pack.</li>
                  <li>No 24/7 NOC, 24/7 SOC, or published on-call product.</li>
                  <li>No published retainer first-response SLA or response-time guarantee.</li>
                  <li>Catalog chat, clock, on-call, and pipeline bullets are registry copy, not live capabilities.</li>
                  <li>Customers cannot burn hours. Staff record the ledger.</li>
                  <li>A paid renewal does not auto-open the next month ledger.</li>
                  <li>Unused hours are not a cash refund. Rollover is not published as a live capability.</li>
                  <li>backup-daily is a separate staff-scoped backup product.</li>
                  <li>A support ticket is a staff thread. It is not a night operations floor.</li>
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
