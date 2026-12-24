import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  FileText,
  HardDrive,
  Lock,
  Mail,
  Ticket,
  Users,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';

const VDR_PLAN = getPlan('vdr-coneshare-starter');
const STORAGE_STARTER = getPlan('storage-starter');
const STORAGE_PRO = getPlan('storage-pro');
const STORAGE_BUSINESS = getPlan('storage-business');
const MAX_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
const OFFICES = listOffices();
const STORAGE_PLANS = [STORAGE_STARTER, STORAGE_PRO, STORAGE_BUSINESS].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Signed-in room desk',
    detail:
      'GET /api/deal-room requires a signed-in session. After sign-in, /portal/deal-room lists rooms this account owns or was invited to. Another account cannot read those rooms. Empty means no room on this account.',
  },
  {
    title: 'Create does not require the marketplace SKU',
    detail:
      'POST /api/deal-room writes a room for the signed-in owner. Opening a room is not gated on buying vdr-coneshare-starter. Create starts the room as active. Kinds include partner, reseller, investor, sales quote, procurement, infrastructure, delivery, marketplace, and general.',
  },
  {
    title: 'Invites need the invitee to sign in',
    detail:
      'The owner invites by email. The invitee signs in with that email and accepts. Until accept, documents and activity stay hidden. Invite mail is attempted when app mail is configured. A missing mailbox is not a public share link.',
  },
  {
    title: 'NDA acceptance is a recorded timestamp',
    detail:
      'New rooms default to NDA required. Accepting an invite can record NDA acceptance on the participant row. This is not a separate e-sign envelope. After the invite is accepted, notes are readable even if that timestamp is still empty.',
  },
  {
    title: 'Documents are notes, not a file vault',
    detail:
      `The room desk stores titled notes: term sheet, quote, statement of work, NDA text, claims pack, or other. There is no portal file upload on this desk. Account files sit on the storage desk. Portal uploads there stop at ${MAX_MB} MB. Downloads stay authenticated attachments.`,
  },
  {
    title: 'VaultVDR bind is optional and adapter-gated',
    detail:
      'The owner can request a VaultVDR bind from the room. Bind succeeds only when a VDR adapter is configured on this deployment. The default stack does not ship that adapter. Buying the SKU writes a paid service row. It does not turn on watermarks or a page-view fleet.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'Signed-in collaboration rooms',
    detail:
      'Rooms hold title, summary, kind, status, participants, notes, and an activity log of room events. Owner can mark negotiating, accepted, closed, or archived. Staff list and close rooms on /admin/deal-rooms.',
  },
  {
    title: 'Published claims, not a diligence pack',
    detail:
      '/portal/data-room lists published claims with verified, estimated, or target status. Investor rooms can attach that claims pack. Cap table, financials, and a deck are not in that room.',
  },
  {
    title: 'One catalog marketplace SKU',
    detail:
      'The plan registry publishes vdr-coneshare-starter. Checkout is INR plus GST and asks you to confirm beta scope. Catalog bullets that mention watermark links or NDA gates are registry copy, not live default-stack capabilities.',
  },
  {
    title: 'Files stay on account storage',
    detail:
      'Paid storage-starter, storage-pro, and storage-business put buckets on /portal/cloud/storage. Bytes sit on this deployment’s file store unless an object-store adapter is configured. This landing does not claim an S3-compatible public API.',
  },
  {
    title: 'Support tickets for missing files or bind failures',
    detail:
      'If a room, invite, or bind does not match what this landing describes, open /portal/support with the room id. Staff hours are support or DevOps retainers. A ticket does not deploy a VDR fleet.',
  },
  {
    title: 'Registry bullets are labels',
    detail:
      'Catalog rows still mention watermark links, engagement activity, and self-hosted data residency. Those strings are registry copy. This landing quotes the plan id and the price. It does not publish them as live capabilities on the default stack.',
  },
];

const FAQS = [
  {
    question: 'What do VaultHost deal rooms ship today?',
    answer:
      'Signed-in rooms on /portal/deal-room. Owners invite people by email, store titled notes, record NDA acceptance, and read a room activity log. Pending invites hide notes until accept. This landing does not publish a virtual data room fleet.',
  },
  {
    question: 'Is VaultVDR a live watermarked file room on the default stack?',
    answer:
      'No. VaultVDR bind is optional. It needs a configured adapter. The default stack does not include that adapter. Portal notes are not watermarked. Page-level view analytics are not published on the default stack.',
  },
  {
    question: 'Which plan can I buy for VaultVDR?',
    answer: VDR_PLAN
      ? `${VDR_PLAN.name} (${VDR_PLAN.id}) is ${paiseToRupees(VDR_PLAN.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} Checkout asks you to confirm beta scope. Buying the SKU writes a paid service row. It does not, by itself, configure the adapter or watermark files.`
      : 'The plan registry is the source of VaultVDR pricing. This landing does not invent a data-room SKU.',
  },
  {
    question: 'Do I need the VaultVDR SKU to open a deal room?',
    answer:
      'No. A signed-in account can open a room. The marketplace SKU is a paid entitlement row. Bind still waits for a configured adapter.',
  },
  {
    question: 'Can anyone download files from this public page?',
    answer:
      'No. This page introduces the product. Room notes stay behind sign-in. Account files stay on the storage desk as authenticated downloads.',
  },
  {
    question: 'Where do I put actual files for a deal?',
    answer: `Use the storage desk after you buy a storage plan. Portal uploads stop at ${MAX_MB} MB. Downloads stay authenticated attachments for that account. A deal room does not upload those files.`,
  },
  {
    question: 'Does NDA acceptance hide notes until a lawyer signs?',
    answer:
      'No. NDA acceptance is a timestamp on the participant row. Pending invites cannot read notes. After accept, notes are readable. This is not an e-sign product.',
  },
  {
    question: 'What compliance wording do you use?',
    answer:
      'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay. A facility certification is not claimed.',
  },
  {
    question: 'How do I ask for a scoped diligence room that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultDealRoomPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Deal rooms"
        eyebrowIcon="shield"
        title={
          <>
            Signed-in deal rooms for notes and invites.{' '}
            <span className="text-signal">No virtual data room fleet is published.</span>
          </>
        }
        description={`Deal rooms are a signed-in collaboration desk. Owners invite people by email, store titled notes, and record NDA acceptance. VaultVDR bind needs a configured adapter that the default stack does not ship. Account files sit on storage with a ${MAX_MB} MB portal upload cap. Catalog watermark bullets are registry copy. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/portal/deal-room/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open deal rooms <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/cloud/storage/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open account storage
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Sign-in</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Rooms stay on the portal</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Notes</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No file upload on the room desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_MB} MB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Storage portal object cap</div>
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
                What ships for deal rooms today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The paid marketplace id is vdr-coneshare-starter. Rooms themselves are a signed-in desk.
                A paid SKU is not a watermarked file fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <FileText className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Users className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <HardDrive className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Mail className="w-8 h-8 text-signal mb-4" /> : null}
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
              Account path: rooms and files, not a VDR fleet
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read the room desk and the storage cap before you treat VaultVDR as live watermarked
              viewing. Staff can close rooms. Bind still needs an adapter.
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
                <li>Sign in. Open /portal/deal-room. Create a room with a title and optional invites.</li>
                <li>Invitees sign in with the invited email and accept. Notes stay hidden until accept.</li>
                <li>Add titled notes. Do not expect a file upload on this desk.</li>
                <li>Put actual files on /portal/cloud/storage after a storage plan. Portal uploads stop at {MAX_MB} MB.</li>
                <li>If you buy vdr-coneshare-starter, confirm beta scope. The paid row does not deploy watermarks. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>If a room or bind fails, open /portal/support with the room id.</li>
              </ol>
              <Link href="/portal/deal-room/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open deal rooms <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Staff fulfillment and ownership</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Staff list rooms on /admin/deal-rooms and can close or archive them. Buying
                vdr-coneshare-starter writes a paid service row after the atomic claim. Default
                fulfillment is staff-managed until a node adapter is assigned. That service row is
                account inventory. It does not configure a VDR adapter and does not watermark notes.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a diligence operations city.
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} The marketplace SKU
              is beta. Storage SKUs sell account files, not a deal-room file vault.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {VDR_PLAN ? (
              <PanelCard className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {VDR_PLAN.id} · {VDR_PLAN.maturity ?? 'beta'} · marketplace
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{VDR_PLAN.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{VDR_PLAN.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(VDR_PLAN.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">
                    {paiseToRupees(VDR_PLAN.price_annual_paise)} /mo billed annually. {CATALOG_TAX_CARD_NOTE}
                  </p>
                </div>
                <p className="text-xs text-text-muted-v4 mt-6">
                  Registry bullets still list watermark links, NDA gates, engagement activity, and
                  residency. Those strings are catalog copy. This landing does not publish them as
                  live capabilities on the default stack. Checkout asks you to confirm beta scope.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${VDR_PLAN.id}`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order VaultVDR Starter <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/deal-room/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Deal rooms
                  </Link>
                </div>
              </PanelCard>
            ) : null}

            {STORAGE_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · account storage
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
                <p className="text-xs text-text-muted-v4 mt-6">
                  Adjacent file path for deal work. Portal uploads stop at {MAX_MB} MB. Downloads stay
                  authenticated attachments. Quota figures on the catalog row are labels.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order storage <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/storage/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Storage landing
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
              Questions before you treat this as a data room fleet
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
                  <li>Sign in and open /portal/deal-room. Create a room if you need a private notes space.</li>
                  <li>Invite people by email. They must sign in with that email to accept.</li>
                  <li>Store titled notes. Put actual files on account storage.</li>
                  <li>Read published claims on /portal/data-room. That list is not a cap table.</li>
                  <li>If you buy the marketplace SKU, confirm beta scope. Bind still needs an adapter.</li>
                  <li>Keep {CONTACT.email.support} and the room id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/deal-room/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Deal rooms <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/cloud/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Account storage <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Staff retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Pricing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/deal-room-notes-and-storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How deal rooms and files are stored <ArrowRight className="h-4 w-4" />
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
                  <li>No public file download from this page.</li>
                  <li>No portal file upload on the deal-room desk.</li>
                  <li>No watermarked viewing on the default stack.</li>
                  <li>No live page-view analytics fleet on the default stack.</li>
                  <li>No separate e-sign envelope for NDA acceptance.</li>
                  <li>NDA timestamp is recorded. Notes are not hard-gated after invite accept.</li>
                  <li>Buying vdr-coneshare-starter does not configure the VDR adapter.</li>
                  <li>Catalog watermark and engagement bullets are registry copy, not live capabilities.</li>
                  <li>Storage portal uploads stop at {MAX_MB} MB. Downloads stay authenticated.</li>
                  <li>This landing does not claim an S3-compatible public API.</li>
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
