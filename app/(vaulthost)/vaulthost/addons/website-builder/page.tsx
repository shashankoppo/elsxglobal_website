import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { ArrowRight, Layers } from 'lucide-react';

const PLAN = getPlan('website-builder-starter');

const FAQS = [
  {
    question: 'Which SKU does this add-on page sell?',
    answer:
      'Website Builder Starter, plan id website-builder-starter. Price and features come from the plan registry. Fulfillment is manual until the builder plane is generally available.',
  },
  {
    question: 'Is there a drag-and-drop editor with a published template count?',
    answer:
      'The registry lists a template library, one published site, custom domain, SSL, and India support. This page does not invent a template count, an AI copy product, or a store checkout.',
  },
  {
    question: 'How is it billed?',
    answer: PLAN
      ? `${paiseToRupees(PLAN.price_monthly_paise)} per month, or ${paiseToRupees(PLAN.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE}`
      : `Price comes from the plan registry at checkout. ${CATALOG_TAX_CARD_NOTE}.`,
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Website builder add-on — Website Builder Starter from the registry | VaultHost',
  description:
    'Website Builder Starter is a plan-registry SKU. Fulfillment is manual until the builder plane is GA. Template counts, AI copy, and store checkout are not claimed on this add-on page.',
  keywords: ['website builder starter', 'VaultHost website builder', 'INR website builder India'],
  canonical: `${CONTACT.website.main}/vaulthost/addons/website-builder/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
    { name: 'Website Builder', url: `${CONTACT.website.main}/vaulthost/addons/website-builder/` },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'Website Builder Starter',
    description: 'Managed website builder SKU. Manual provision until the builder plane is GA.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Website Builder',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: `${CONTACT.website.main}/vaulthost/addons/website-builder/`,
    breadcrumb: [
      { name: 'Home', url: `${CONTACT.website.main}/` },
      { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
      { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
      { name: 'Website Builder', url: `${CONTACT.website.main}/vaulthost/addons/website-builder/` },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'Website Builder Starter',
      description: 'Managed website builder SKU. Manual provision until the builder plane is GA.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'Website Builder',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <PageHeroV4
        eyebrow="Add-ons · Website builder"
        title={
          <>
            Website Builder Starter.{' '}
            <span className="text-signal">Manual provision until GA.</span>
          </>
        }
        description="This add-on URL sells the registry SKU website-builder-starter. The plan includes one published site, a template library, custom domain, SSL, and India support. A counted template catalog, AI layout generation, and store checkout are not claimed here."
      />

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <Layers className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Registry features</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-1">
                  {(PLAN?.features || []).map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What happens next</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Checkout website-builder-starter in INR.</li>
                  <li>Staff provision the site until the builder plane is GA.</li>
                  <li>Use Portal Support if you need the custom domain attached.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>No published template count on this page.</li>
                  <li>No AI copy or image generator claimed here.</li>
                  <li>No store cart or inventory product on this SKU.</li>
                </ul>
              </PanelCardBody>
            </PanelCard>
          </div>

          {PLAN ? (
            <PanelCard className="mt-8">
              <PanelCardBody>
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">{PLAN.name}</h3>
                <p className="text-sm text-text-secondary-v4 mb-3">{PLAN.short_description}</p>
                <p className="text-2xl font-semibold text-signal mb-2">
                  {paiseToRupees(PLAN.price_monthly_paise)}
                  <span className="text-sm text-text-muted-v4">/mo</span>
                </p>
                <p className="text-xs text-text-muted-v4 mb-4">
                  {paiseToRupees(PLAN.price_annual_paise)}/mo billed annually. {CATALOG_TAX_CARD_NOTE}.
                </p>
                <Link
                  href="/vaulthost/checkout/?plan=website-builder-starter"
                  className="inline-flex items-center gap-2 text-sm text-signal"
                >
                  Checkout Website Builder Starter <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelCardBody>
            </PanelCard>
          ) : null}
        </div>
      </section>

      <section className="relative py-16 bg-ink-surface border-t border-hairline">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-6">Questions</h2>
          {FAQS.map((faq) => (
            <div key={faq.question} className="mb-5">
              <h3 className="text-sm font-semibold text-text-primary-v4 mb-1">{faq.question}</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p>
            </div>
          ))}
          <p className="mt-8 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
          <Link href="/vaulthost/website-builder/" className="mt-4 inline-flex items-center gap-2 text-sm text-signal">
            Website builder product landing <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
