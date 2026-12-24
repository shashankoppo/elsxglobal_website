import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Database,
  HardDrive,
  Headphones,
  Server,
  ShieldCheck,
  Ticket,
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

const BACKUP_PLAN = getPlan('backup-daily');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const BACKUP_PLANS = [BACKUP_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'No signed-in backup desk',
    detail:
      'There is no /portal/cloud/backup console and no customer backup API that lists daily offsite copies. After sign-in, /portal shows the service row fulfillment wrote. Empty snapshot lists stay empty. A failed load is not a live snapshot fleet with zero copies.',
  },
  {
    title: 'Checkout writes billing inventory',
    detail:
      'Buying backup-daily creates a paid order. After the atomic claim, fulfillment writes a hosting_services row. Default fulfillment is staff-managed until a node adapter is assigned. That row is account inventory. It does not start a daily snapshot job, attach an object store, or publish a restore calendar.',
  },
  {
    title: 'Coverage and restore go through support',
    detail:
      'Signed-in customers open /portal/support to name the services that should be covered and to request a restore. A ticket is a staff thread. It is not a one-click restore, not an included monthly restore counter, and not a published RPO or RTO.',
  },
  {
    title: 'Compute snapshot is a separate service action',
    detail:
      'On an owned compute service, /portal/service can request a snapshot through /api/portal/server-action or POST /api/cloud/vps. Manual hosts record a requested row and say the machine was not contacted. A hypervisor adapter may finish a snapshot when that adapter is live. That action is not the backup-daily SKU, and it does not publish retention.',
  },
  {
    title: 'Snapshot rows are inventory, not offsite copies',
    detail:
      'GET /api/cloud/vps?action=snapshots can return stored backup_snapshots rows or a live adapter list when the adapter answers. A stored name is not proof of an offsite object, a restore image, or a 7-day clock. This landing does not publish a customer object-store backup bucket.',
  },
  {
    title: 'No restore API on this product',
    detail:
      'The platform does not ship a customer restore endpoint, a portal restore calendar, or a granular file picker. Staff may restore from a ticket after they confirm scope. Credentials for a recovered host appear on the owning signed-in session only after delivery.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'One catalog SKU: backup-daily',
    detail: BACKUP_PLAN
      ? `${BACKUP_PLAN.name} (${BACKUP_PLAN.id}) is the only backup plan in the registry. Catalog bullets still mention daily offsite snapshots, retention, and included restores. Those strings are registry copy. This landing does not publish them as live capabilities.`
      : 'The plan registry publishes one backup SKU. A daily offsite snapshot fleet is not published.',
  },
  {
    title: 'Staff fulfillment after payment',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff confirm which services are in scope. Paying the retainer does not install a backup agent and does not snapshot every host on the account.',
  },
  {
    title: 'Support tickets for scope and restore',
    detail:
      'Open /portal/support with the service id when you need coverage recorded or a restore attempted. Staff hours beyond that thread are support or DevOps retainers. A ticket does not mint a restore success rate.',
  },
  {
    title: 'Adjacent compute snapshot path',
    detail:
      'A VPS or dedicated service may request a snapshot from the service desk. Panel adapters can refuse. Manual fulfillment records the request. That path does not replace a scoped backup retainer, and restore still follows staff.',
  },
  {
    title: 'Platform database dump is operator ops',
    detail:
      'This control plane runs a nightly database dump for the platform itself. That job is not a customer product. Buying backup-daily does not sell those dumps, and this landing does not publish dump retention or a remote copy as a customer feature.',
  },
  {
    title: 'No daily snapshot fleet on this landing',
    detail:
      'This platform does not publish a customer daily snapshot fleet, a retention clock, a restore success rate, or an RPO/RTO figure. A wider recovery scope is a quoted sales conversation, not a second catalog SKU.',
  },
];

const FAQS = [
  {
    question: 'What does Daily Backup Retainer sell today?',
    answer: BACKUP_PLAN
      ? `${BACKUP_PLAN.name} (${BACKUP_PLAN.id}) sells a paid backup retainer on the signed-in account. Support confirms which services are covered. Daily offsite snapshots, a retention clock, and included restores are not published as live capabilities.`
      : 'The backup SKU sells a staff-scoped retainer. A snapshot fleet is not published.',
  },
  {
    question: 'Is there more than one backup SKU?',
    answer:
      'No. The plan registry publishes backup-daily only. Checkout rejects ids that are not in the registry. This landing does not invent a Pro backup pack, a free backup tier, or a disaster-recovery SKU.',
  },
  {
    question: 'Does buying the plan start daily snapshots?',
    answer:
      'No. Checkout stores a paid order. Fulfillment writes a service row. Default fulfillment is staff-managed. There is no customer daily backup job, no retention enforcer, and no restore calendar on this SKU.',
  },
  {
    question: 'When do credentials appear?',
    answer:
      'This SKU does not deliver backup-agent passwords. If staff restore a hosting service, credentials for that host appear on the owning signed-in session after delivery. Other accounts cannot read that service.',
  },
  {
    question: 'Can I restore from the portal?',
    answer:
      'No. There is no portal restore button and no restore API. Open /portal/support with the service id. A compute snapshot request, when available, is a different action and is not a restore.',
  },
  {
    question: 'Can staff see my backup retainer?',
    answer:
      'Staff can list paid services and support tickets. That is fulfillment and ops. It is not a 24/7 backup operations floor, and it does not publish a snapshot fleet.',
  },
  {
    question: 'How is the backup plan billed?',
    answer: BACKUP_PLAN
      ? `${BACKUP_PLAN.name} (${BACKUP_PLAN.id}) is ${paiseToRupees(BACKUP_PLAN.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} PCI-DSS compliant payment processing via Razorpay. That SKU sells a staff-scoped retainer. It is not a live snapshot fleet.`
      : `Backup prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Is there a published RPO, RTO, or retention SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish an RPO, an RTO, a retention window, a restore success rate, or a backup-specific uptime figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a backup guarantee.`
      : 'This landing does not publish an RPO, an RTO, or a retention SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for recovery scope that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultBackupPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Backup"
        eyebrowIcon="server"
        title={
          <>
            Staff-scoped backup retainer.{' '}
            <span className="text-signal">No snapshot fleet is published.</span>
          </>
        }
        description="Daily Backup Retainer sells backup-daily from the plan registry. Support confirms which services are covered. Restore requests go through portal support. A daily offsite snapshot job, a retention clock, and one-click restore are not published. The nightly platform database dump is operator ops for this control plane, not this customer SKU. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=backup-daily&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Start with Daily Backup Retainer <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/support/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open portal support
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">backup-daily in the plan registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff scope</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Coverage recorded with support</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No restore API</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Restore is a staff ticket</div>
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
                What ships for customer backup today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The paid plan id is backup-daily. Coverage and restore go through /portal/support. A
                stored retainer is not a daily offsite snapshot fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <HardDrive className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <HardDrive className="w-8 h-8 text-signal mb-4" /> : null}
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
              Account path: scoped retainer, not a snapshot fleet
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read the service row and the support thread before you treat a paid retainer as a
              restore calendar. Object storage is a file store. Compute snapshots are a service action.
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
                <li>Confirm backup-daily is the backup plan id. Do not check out a backup SKU that is not published.</li>
                <li>Buy the plan in INR. {CATALOG_TAX_CARD_NOTE}. Complete payment through Razorpay checkout.</li>
                <li>Sign in and open /portal. Confirm the paid service row is on this account.</li>
                <li>Open /portal/support. Name the services and data that should be covered.</li>
                <li>Request a restore on the same ticket thread. Do not treat checkout as a restore calendar.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent an RPO.</li>
              </ol>
              <Link href="/portal/support/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open portal support <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Staff fulfillment and ownership</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Staff confirm coverage after payment. Default fulfillment stays staff-managed until a
                node adapter is assigned. A compute snapshot on a manual host records a request. It
                does not prove an offsite copy. Credentials for a recovered host stay on the owning
                signed-in session after delivery.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a backup datacenter or an offsite city.
              </p>
              <Link href="/vaulthost/addons/backups/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Backup add-on page <ArrowRight className="h-3.5 w-3.5" />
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} The backup SKU sells a
              staff-scoped retainer. Retainers sell staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {BACKUP_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff-scoped retainer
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
                <p className="text-xs text-text-muted-v4 mt-6">
                  Registry bullets still list daily offsite snapshots, a retention window, and included
                  restores. Those strings are catalog copy. This landing does not publish them as live
                  capabilities. Scope and restore follow support.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/support/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Portal support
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
                  Retainer hours are staff work. They do not start a daily snapshot job or publish a retention clock.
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
              Questions before you treat this as a snapshot fleet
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
                  <li>Confirm backup-daily is the only backup plan on this page. Do not check out an id that is not in the registry.</li>
                  <li>Buy the retainer and open the portal after sign-in.</li>
                  <li>Open portal support. Record coverage. Do not assume checkout started a daily snapshot job.</li>
                  <li>If you need a restore, keep the ticket id and the service id on that thread.</li>
                  <li>If a compute snapshot is needed on a VPS, use the service desk. That action is not this SKU.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/addons/backups/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Backup add-on <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VPS catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Object storage <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/backup-retainer-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How the backup retainer is scoped <ArrowRight className="h-4 w-4" />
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
                  <li>Only backup-daily is published. There is no free backup tier and no Pro backup pack.</li>
                  <li>No daily offsite snapshot fleet, retention clock, or included restore counter.</li>
                  <li>No published RPO, RTO, restore success rate, or backup-specific uptime figure.</li>
                  <li>No signed-in backup desk and no customer restore API.</li>
                  <li>Compute snapshots are a service action. They are not this SKU.</li>
                  <li>The nightly platform database dump is operator ops, not a customer product.</li>
                  <li>Object storage is a file store. It is not a backup vault.</li>
                  <li>A support ticket is a staff thread. It is not one-click restore.</li>
                  <li>Retainers are staff hours. They do not attach a snapshot fleet.</li>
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
