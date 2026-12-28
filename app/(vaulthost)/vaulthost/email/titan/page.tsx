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

const CANONICAL = 'https://www.elsxglobal.com/vaulthost/email/titan/';
const EMAIL_PLANS = getActivePlans('email_hosting')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const STARTER = EMAIL_PLANS.find((plan) => plan.id === 'email-starter') ?? EMAIL_PLANS[0];
const UPTIME_CLAIM = getClaim('uptime_sla');

const FAQS = [
  {
    question: 'Is this URL a separate mailbox product?',
    answer:
      'No. This bookmark stays live. The catalog products are email-starter and email-business from the plan registry. This page describes custom-domain inbox access after a paid email service exists.',
  },
  {
    question: 'Does payment create webmail or IMAP logins?',
    answer:
      'No. Payment creates an order and, after claim, a hosting service. Default fulfillment is staff-managed until a node adapter is assigned. Mailboxes wait for credential delivery because create_email_account uses the stored panel username.',
  },
  {
    question: 'Are webmail, IMAP, and SMTP live on every service?',
    answer:
      'Those strings are catalog labels on the registry rows. Staff or the configured mail adapter create the mailbox on the delivered host. This landing does not invent a webmail URL, a sample password, or a client screenshot.',
  },
  {
    question: 'Is there an unlimited mailbox or alias pack?',
    answer:
      'No. Catalog mailbox counts are labels. create_email_account does not advertise unlimited aliases. Named extra mailboxes go through staff or sales.',
  },
  {
    question: 'Who publishes MX and authentication records?',
    answer:
      'DNS stays with the domain owner. Email Starter catalog copy includes DKIM, SPF, and DMARC guidance. This page does not auto-write those records.',
  },
  {
    question: 'Is there a published mailbox uptime or spam-catch figure?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a spam-catch percentage or a mailbox credit clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a mailbox guarantee.`
      : 'This landing does not publish a spam-catch percentage or a mailbox credit clock. Availability figures stay in the claims registry.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Custom-domain inbox access on VaultHost',
  description:
    'Custom-domain mailboxes after a paid Email Starter or Email Business service. Webmail and IMAP are catalog labels. Credentials and DNS come first. No separate inbox SKU.',
  keywords: ['custom domain email India', 'VaultHost mailbox access', 'email-starter webmail IMAP'],
  canonical: CANONICAL,
  breadcrumb: [
    { name: 'Home', url: 'https://www.elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
    { name: 'Email', url: 'https://www.elsxglobal.com/vaulthost/email/' },
    { name: 'Inbox access', url: CANONICAL },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'VaultHost custom-domain inbox access',
    description:
      'Mailbox access notes for paid VaultHost email SKUs. Credentials and a domain come before webmail or IMAP.',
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
      { name: 'Inbox access', url: CANONICAL },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'VaultHost custom-domain inbox access',
      description:
        'Mailbox access notes for paid VaultHost email SKUs. Credentials and a domain come before webmail or IMAP.',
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
          eyebrow="Email · Inbox access"
          eyebrowIcon="server"
          title={
            <>
              Mail on your domain.{' '}
              <span className="text-signal">Access after credentials exist.</span>
            </>
          }
          description="This bookmark used to describe a third-party inbox brand. The live catalog is VaultHost Email Starter and Email Business. Checkout is INR. Tax follows the buyer billing country. Mailboxes are created after staff deliver credentials and the service has a domain. Webmail, IMAP, and SMTP on the catalog rows are labels until fulfillment records the host."
        />

        <div className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">What you can buy</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                {STARTER
                  ? `${STARTER.name} (plan id ${STARTER.id}) lists ${paiseToRupees(STARTER.price_monthly_paise)} per month as a registry list price. ${CATALOG_TAX_CARD_NOTE}. Catalog bullets: ${STARTER.features.join(', ')}.`
                  : 'Email SKUs come from the plan registry. Ask sales if the catalog rows are missing in this environment.'}{' '}
                Email Business is the second active SKU. Prices are plan prices, not a per-mailbox tariff.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">When a mailbox exists</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                The signed-in action create_email_account refuses the request until credentials are
                delivered. A service with no domain cannot host a mailbox. The configured mail
                adapter creates the account on the panel. If the panel rejects the request, the
                email_accounts row is not written. The signed-in service desk shows a mailbox form
                after credentials and a domain exist.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">How you read the mail</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                After staff deliver the host, they can share the webmail or IMAP settings that
                belong to that panel. This page does not publish a generic hostname, port table, or
                client walkthrough for a product VaultHost does not sell. Ask Portal Support with
                the service id if the settings are not on the delivered credentials.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">DNS and public mail</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Public delivery starts after MX points at the delivered host. SPF, DKIM, and DMARC
                stay with the domain owner. VaultDNS can store those records after a DNS plan is on
                the account. This landing does not claim a five-minute DNS setup clock.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Storage figures</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Catalog storage such as 10 GB or 50 GB per mailbox is a label on the registry row.
                If the mailbox action omits a quota, the stored row defaults to 1024 MB. This
                landing does not claim the catalog gigabyte figures are applied on the mail panel
                automatically.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Optional forward</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                After credentials exist, a mailbox can store an optional forward address. That is
                not a routing desk and not an unlimited alias pack. Forwarding notes live on the
                email-routing landing.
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
                  STARTER
                    ? `/vaulthost/checkout/?plan=${STARTER.id}&billing=monthly`
                    : '/vaulthost/email/'
                }
                className="inline-flex items-center gap-2 text-sm text-signal"
              >
                Checkout Email Starter <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email/" className="inline-flex items-center gap-2 text-sm text-signal">
                Email landing <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email/workspace/" className="inline-flex items-center gap-2 text-sm text-signal">
                Team mailbox notes <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/email-routing/" className="inline-flex items-center gap-2 text-sm text-signal">
                Forwarding notes <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/vaulthost/kb/create-mailbox-after-credentials/"
                className="inline-flex items-center gap-2 text-sm text-signal"
              >
                Mailbox guide <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
