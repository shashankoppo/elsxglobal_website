import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ArrowRight } from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { getActivePlans, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const CANONICAL = 'https://www.elsxglobal.com/vaulthost/email/workspace/';
const EMAIL_PLANS = getActivePlans('email_hosting')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const BUSINESS = EMAIL_PLANS.find((plan) => plan.id === 'email-business') ?? EMAIL_PLANS[EMAIL_PLANS.length - 1];
const UPTIME_CLAIM = getClaim('uptime_sla');

const FAQS = [
  {
    question: 'Does VaultHost resell a third-party productivity suite from this URL?',
    answer:
      'No. This bookmark stays live. VaultHost does not sell a suite SKU here. Team mailboxes come from email-starter and email-business in the plan registry.',
  },
  {
    question: 'Which SKU fits a small team?',
    answer:
      'Email Starter catalog copy lists 5 mailboxes. Email Business catalog copy lists 25 mailboxes, aliases, and forwarders. Those counts are labels on the registry rows. They are not a per-user checkout meter and not a hard cap on create_email_account.',
  },
  {
    question: 'Does checkout create the team mailbox pack?',
    answer:
      'No. Checkout stores the order. After claim, a hosting service is written. Default fulfillment is staff-managed until a node adapter is assigned. Mailboxes wait for credential delivery and a domain on that service.',
  },
  {
    question: 'Is a document drive, meeting room, or admin console included?',
    answer:
      'No. This landing sells VaultHost email SKUs. File storage, meetings, and a suite admin console are not catalog email features. Object storage on this platform is a separate inventory desk when purchased.',
  },
  {
    question: 'Is migration included for free?',
    answer:
      'No. A migration request is a staff conversation after the service exists. Open the contact page with the service id. This landing does not claim a free mailbox move or a zero-downtime cutover.',
  },
  {
    question: 'Is there a published team-mail SLA?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a mailbox credit clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a team-mail guarantee.`
      : 'This landing does not publish a mailbox credit clock. Availability figures stay in the claims registry.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Team mailboxes on VaultHost',
  description:
    'Team mailboxes from Email Starter and Email Business. INR checkout. Tax follows the buyer billing country. Mailboxes wait for credentials. Catalog mailbox counts are labels. No suite SKU.',
  keywords: ['team email hosting India', 'VaultHost email-business', 'business mailboxes INR GST'],
  canonical: CANONICAL,
  breadcrumb: [
    { name: 'Home', url: 'https://www.elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
    { name: 'Email', url: 'https://www.elsxglobal.com/vaulthost/email/' },
    { name: 'Team mailboxes', url: CANONICAL },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'VaultHost team mailboxes',
    description:
      'Team mailbox catalog for paid VaultHost email SKUs. Credentials and a domain come before mailbox create.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Email Hosting',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: CANONICAL,
    breadcrumb: [
      { name: 'Home', url: 'https://www.elsxglobal.com/' },
      { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
      { name: 'Email', url: 'https://www.elsxglobal.com/vaulthost/email/' },
      { name: 'Team mailboxes', url: CANONICAL },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'VaultHost team mailboxes',
      description:
        'Team mailbox catalog for paid VaultHost email SKUs. Credentials and a domain come before mailbox create.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'Email Hosting',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <div className="v4-page bg-ink min-h-screen pb-24">
        <PageHeroV4
          eyebrow="Email · Team mailboxes"
          eyebrowIcon="server"
          title={
            <>
              Mailboxes for a small team.{' '}
              <span className="text-signal">Registry SKUs, then staff delivery.</span>
            </>
          }
          description="This bookmark used to describe a third-party suite reseller offer. The live catalog is VaultHost Email Starter and Email Business. Prices are plan prices in INR. Tax follows the buyer billing country. Checkout does not create the mailbox pack. Staff deliver credentials, then mailboxes are created on the stored domain. Lead reasons are data sovereignty, INR invoices, and local engineering support."
        />

        <div className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Email Business on the registry</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                {BUSINESS
                  ? `${BUSINESS.name} (plan id ${BUSINESS.id}) lists ${paiseToRupees(BUSINESS.price_monthly_paise)} per month as a registry list price, or ${paiseToRupees(BUSINESS.price_annual_paise)} per month billed annually. ${CATALOG_TAX_CARD_NOTE}. Catalog bullets: ${BUSINESS.features.join(', ')}.`
                  : 'Email SKUs come from the plan registry. Ask sales if the catalog rows are missing in this environment.'}{' '}
                Those bullets are labels. They are not applied as a live pack at payment.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Starter for a smaller set</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Email Starter remains the entry SKU. Catalog copy lists 5 mailboxes, webmail plus
                IMAP and SMTP, a spam filter, and DKIM, SPF, and DMARC guidance. Guidance is not an
                auto-written DNS change. Extra mailboxes beyond the catalog label go through staff
                or sales.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">How team mailboxes are created</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                After credentials exist, staff or the signed-in create_email_account action can
                create each local part on the stored domain. The action uses the panel username on
                the service. An awaiting-credentials row cannot create mailboxes. The signed-in
                service desk shows that mailbox form after credentials and a domain exist. Passwords
                are hashed and are not returned on list payloads.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Aliases and forwards</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Email Business catalog copy lists aliases and forwarders. The mailbox action can
                store an optional forward address after the adapter accepts the mailbox. That is
                not unlimited aliases, not a catch-all console, and not a routing SKU. Forwarding
                notes live on the email-routing landing.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">What this is not</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                This URL is not a document drive, meeting product, chat suite, or device-management
                console. It is not a per-user rupee tariff. It does not claim production platform
                SMTP for order or auth notices. PCI-DSS compliant payment processing is via
                Razorpay.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">How to ask for more</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Use the contact page, {CONTACT.email.sales}, or {CONTACT.phone.primary} when the
                team needs a setup outside the two catalog SKUs. Support after a service exists is{' '}
                {CONTACT.email.support}. A quoted setup is not a catalog SKU until it is added to
                the plan registry.
              </p>
            </PanelCard>
          </div>

          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 space-y-4">
            {FAQS.map((faq) => (
              <PanelCard key={faq.question} className="v4-panel p-6">
                <h3 className="text-base font-medium text-text-primary-v4 mb-2">{faq.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p>
              </PanelCard>
            ))}
          </div>

          <div className="max-w-3xl mx-auto px-4 text-center mt-12">
            <p className="text-sm text-text-muted-v4 mb-6">
              Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
              {CONTACT.phone.secondary}
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href={
                  BUSINESS
                    ? `/vaulthost/checkout/?plan=${BUSINESS.id}&billing=monthly`
                    : '/vaulthost/email/'
                }
                className="inline-flex items-center gap-2 text-sm text-signal"
              >
                Checkout Email Business <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email/" className="inline-flex items-center gap-2 text-sm text-signal">
                Email landing <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email/titan/" className="inline-flex items-center gap-2 text-sm text-signal">
                Inbox access notes <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email-routing/" className="inline-flex items-center gap-2 text-sm text-signal">
                Forwarding notes <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact/?intent=quote&product=email" className="inline-flex items-center gap-2 text-sm text-signal">
                Request a custom mail setup <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
