import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getActivePlans, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_NOTE, CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { MAX_OBJECT_BYTES, STORAGE_REGIONS } from '@/lib/storage/objectKeys';
import { ArrowRight, Database, HardDrive, Lock, MapPin } from 'lucide-react';

const MAX_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
const STORAGE_PLANS = getActivePlans('object_storage');

const FAQS = [
  {
    question: 'Is this a public S3 endpoint with a per-GB tariff?',
    answer:
      'No. Storage Starter, Pro, and Business sell the account file store on this deployment. Bytes sit on the platform file store unless the operator configured a non-loopback object-store adapter. A published per-GB price, a zero-egress tariff, and a public bucket URL are not claimed here.',
  },
  {
    question: 'How large can one object be?',
    answer: `The storage desk rejects objects larger than ${MAX_MB} MB. That cap is the same limit the portal uses.`,
  },
  {
    question: 'Do Mumbai, Frankfurt, or Virginia region names place a replica there?',
    answer:
      'No. Those names are inventory labels on the bucket. They are not proof of a replica, a city ping, or an anycast read path.',
  },
  {
    question: 'Can I use lifecycle rules, versioning, or cross-region replication from this page?',
    answer:
      'Those controls are not claimed on this landing. The desk lists buckets and objects for the signed-in account, uploads, downloads, and deletes. Adapter status is reported on the desk.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Object storage add-on — account file store on this deployment | VaultHost',
  description: `Paid VaultHost storage plans for this deployment’s file store. ${MAX_MB} MB max object, owner-only portal access, INR from the plan registry. No zero-egress or anycast claim.`,
  keywords: [
    'VaultHost object storage',
    'account file store India',
    'storage starter INR',
    'portal upload download',
  ],
  canonical: `${CONTACT.website.main}/vaulthost/addons/object-storage/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
    { name: 'Object Storage', url: `${CONTACT.website.main}/vaulthost/addons/object-storage/` },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'VaultHost object storage',
    description:
      'Account-scoped buckets on this deployment. Registry prices. No zero-egress tariff and no anycast replica map.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Object Storage',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: `${CONTACT.website.main}/vaulthost/addons/object-storage/`,
    breadcrumb: [
      { name: 'Home', url: `${CONTACT.website.main}/` },
      { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
      { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
      { name: 'Object Storage', url: `${CONTACT.website.main}/vaulthost/addons/object-storage/` },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'VaultHost object storage',
      description:
        'Account-scoped buckets on this deployment. Registry prices. No zero-egress tariff and no anycast replica map.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'Object Storage',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}

      <PageHeroV4
        eyebrow="Add-ons · Object storage"
        title={
          <>
            Account buckets on this deployment.{' '}
            <span className="text-signal">Owner access only.</span>
          </>
        }
        description={`Checkout a Storage Starter, Pro, or Business plan, then create buckets on the signed-in storage desk. Uploads are capped at ${MAX_MB} MB. Region names are inventory labels. A global CDN, a published egress schedule, and a zero-egress tariff are not claimed.`}
      />

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Portal</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Upload and download</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">{MAX_MB} MB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max object size</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Labels</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Region names are inventory</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Registry prices. {CATALOG_TAX_STAT_LABEL}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-3">What the storage desk does</h2>
          <p className="text-text-secondary-v4 max-w-3xl mb-10 leading-relaxed">
            The desk is the same product as /vaulthost/storage. This add-on URL exists so older links
            still land on an honest description. Create a bucket, upload an object, download it, or
            delete it. Empty buckets stay empty. The desk does not invent sample files.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <HardDrive className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Platform file store</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Default uploads write to this deployment and are served only to the signed-in owner.
                  A public object URL is not published in that mode.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <Database className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Optional object-store adapter</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  When the operator configures a non-loopback object-store endpoint, portal upload
                  writes there. That is still not a global CDN and still not a published egress tariff.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <MapPin className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Region labels</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  {STORAGE_REGIONS.map((region) => region.label).join(', ')} are inventory labels.
                  Choosing one does not prove a replica in that city.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <Lock className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Owner access</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  List, upload, download, and delete stay on the signed-in account. Creates need a
                  paid storage plan. Quota names on the SKU (25 GB, 100 GB, 1 TB) are catalog labels.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Setup</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Checkout a storage plan in INR.</li>
                  <li>Open the portal storage desk and create a bucket.</li>
                  <li>Upload objects up to {MAX_MB} MB from the console.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>No published zero-egress tariff or anycast stream.</li>
                  <li>No durability-nines SLA on this page.</li>
                  <li>Lifecycle rules, public CORS editors, and multi-region replication are not claimed here.</li>
                </ul>
              </PanelCardBody>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="relative py-16 bg-ink-surface border-y border-hairline">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-3">Registry prices</h2>
          <p className="text-text-secondary-v4 mb-8">
            Amounts come from the plan registry. Annual figures are the monthly equivalent when billed
            annually. {CATALOG_TAX_NOTE}
          </p>
          <div className="grid sm:grid-cols-3 gap-5">
            {STORAGE_PLANS.map((plan) => (
              <PanelCard key={plan.id}>
                <PanelCardBody>
                  <h3 className="text-base font-semibold text-text-primary-v4 mb-1">{plan.name}</h3>
                  <p className="text-2xl font-semibold text-signal mb-2">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm text-text-muted-v4">/mo</span>
                  </p>
                  <p className="text-xs text-text-muted-v4 mb-3">
                    {paiseToRupees(plan.price_annual_paise)}/mo billed annually
                  </p>
                  <p className="text-sm text-text-secondary-v4 mb-4">{plan.short_description}</p>
                  <ul className="text-xs text-text-secondary-v4 space-y-1 mb-4">
                    {plan.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}`}
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Checkout {plan.name} <ArrowRight className="h-4 w-4" />
                  </Link>
                </PanelCardBody>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-6">Questions</h2>
          <div className="space-y-5">
            {FAQS.map((faq) => (
              <div key={faq.question}>
                <h3 className="text-sm font-semibold text-text-primary-v4 mb-1">{faq.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-sm text-text-muted-v4">
            Questions: {CONTACT.email.support}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Link href="/portal/cloud/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the storage desk <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/storage/" className="text-sm text-text-muted-v4">
              Full storage landing
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
