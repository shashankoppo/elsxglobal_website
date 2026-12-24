import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { ArrowRight, HardDrive } from 'lucide-react';

const PLAN = getPlan('backup-daily');

const FAQS = [
  {
    question: 'Is this a named third-party backup appliance?',
    answer:
      'No. The purchasable product is the Daily Backup Retainer SKU backup-daily. Support confirms which services and data are covered. Platform database dumps are a separate operations path.',
  },
  {
    question: 'Does checkout give me one-click restore in the portal?',
    answer:
      'No. Restore is requested through support. The retainer stays on the account after purchase. This page does not claim 90-day retention or granular file restore.',
  },
  {
    question: 'How is it billed?',
    answer: PLAN
      ? `${paiseToRupees(PLAN.price_monthly_paise)} per month, or ${paiseToRupees(PLAN.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE}`
      : `Price comes from the plan registry at checkout. ${CATALOG_TAX_CARD_NOTE}.`,
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Backup add-on — Daily Backup Retainer from the plan registry | VaultHost',
  description:
    'The VaultHost backup add-on is the Daily Backup Retainer SKU. Scope is agreed with support and billed in INR. Tax follows the buyer billing country. Named appliance restore claims are not published here.',
  keywords: ['daily backup retainer', 'VaultHost backup add-on', 'INR backup India'],
  canonical: `${CONTACT.website.main}/vaulthost/addons/backups/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
    { name: 'Backups', url: `${CONTACT.website.main}/vaulthost/addons/backups/` },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'Daily Backup Retainer',
    description: 'Customer backup retainer. Scope confirmed with support. INR plus GST.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Backup',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: `${CONTACT.website.main}/vaulthost/addons/backups/`,
    breadcrumb: [
      { name: 'Home', url: `${CONTACT.website.main}/` },
      { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
      { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
      { name: 'Backups', url: `${CONTACT.website.main}/vaulthost/addons/backups/` },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'Daily Backup Retainer',
      description: 'Customer backup retainer. Scope confirmed with support. INR plus GST.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'Backup',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <PageHeroV4
        eyebrow="Add-ons · Backups"
        title={
          <>
            Daily Backup Retainer.{' '}
            <span className="text-signal">Scope with support.</span>
          </>
        }
        description="Buy backup-daily from the plan registry. Support records which VaultHost services are covered. This add-on URL does not sell a named backup appliance, a 90-day retention window, or one-click restore."
      />

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <HardDrive className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What you buy</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  {PLAN?.short_description} Catalog bullets on that SKU still mention snapshots, retention, and restores. Those strings are registry copy. This add-on URL does not publish them as live capabilities.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What happens next</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Checkout backup-daily in INR.</li>
                  <li>Open a support ticket to confirm covered services.</li>
                  <li>Keep the retainer on the account with other VaultHost products.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>Not a full disaster-recovery contract.</li>
                  <li>Not the nightly platform database dump.</li>
                  <li>No published off-site city or encryption-key product on this page.</li>
                </ul>
              </PanelCardBody>
            </PanelCard>
          </div>

          {PLAN ? (
            <PanelCard className="mt-8">
              <PanelCardBody>
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">{PLAN.name}</h3>
                <p className="text-2xl font-semibold text-signal mb-2">
                  {paiseToRupees(PLAN.price_monthly_paise)}
                  <span className="text-sm text-text-muted-v4">/mo</span>
                </p>
                <p className="text-xs text-text-muted-v4 mb-4">
                  {paiseToRupees(PLAN.price_annual_paise)}/mo billed annually. {CATALOG_TAX_CARD_NOTE}.
                </p>
                <Link
                  href="/vaulthost/checkout/?plan=backup-daily"
                  className="inline-flex items-center gap-2 text-sm text-signal"
                >
                  Checkout Daily Backup Retainer <ArrowRight className="h-4 w-4" />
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
          <Link href="/vaulthost/backup/" className="mt-4 inline-flex items-center gap-2 text-sm text-signal">
            Full backup landing <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}
