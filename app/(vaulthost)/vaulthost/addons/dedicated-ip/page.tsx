import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getPlan } from '@/lib/platform/plan-registry';
import { ArrowRight, Network } from 'lucide-react';

const PLAN = getPlan('dedicated-ip-addon');
const MONTHLY_INR = PLAN ? PLAN.price_monthly_paise / 100 : null;

const FAQS = [
  {
    question: 'Is there a dedicated-ip SKU in the plan registry?',
    answer: PLAN
      ? `Yes. The catalog id is ${PLAN.id}. The monthly list price is ₹${MONTHLY_INR?.toLocaleString('en-IN')} before destination tax.`
      : 'The dedicated IPv4 SKU is not loaded from the plan registry on this render.',
  },
  {
    question: 'When does the portal show an address?',
    answer:
      'The service record shows a static IPv4 only after fulfillment records one. Until then the portal states that the address is not included.',
  },
  {
    question: 'Is a free IPv6 block or a city picker included?',
    answer:
      'No. This page does not sell a complimentary IPv6 prefix, reverse-DNS editor, or Mumbai / Singapore / Dubai address inventory.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Static IPv4 add-on — catalog SKU, address after fulfillment | VaultHost',
  description:
    'VaultHost sells a paid static IPv4 add-on from the plan registry. The portal shows an address only after fulfillment records one.',
  keywords: ['static IPv4 VaultHost', 'VPS dedicated IP India', 'optional add-on IPv4'],
  canonical: `${CONTACT.website.main}/vaulthost/addons/dedicated-ip/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
    { name: 'Static IPv4', url: `${CONTACT.website.main}/vaulthost/addons/dedicated-ip/` },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'Static IPv4 add-on',
    description: 'Paid static IPv4 on an eligible hosting service. Address appears after fulfillment records it.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Network',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: `${CONTACT.website.main}/vaulthost/addons/dedicated-ip/`,
    breadcrumb: [
      { name: 'Home', url: `${CONTACT.website.main}/` },
      { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
      { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
      { name: 'Static IPv4', url: `${CONTACT.website.main}/vaulthost/addons/dedicated-ip/` },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'Static IPv4 add-on',
      description: 'Paid static IPv4 on an eligible hosting service. Address appears after fulfillment records it.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'Network',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <PageHeroV4
        eyebrow="Add-ons · Static IPv4"
        title={
          <>
            Static IPv4 when fulfillment records it.{' '}
            <span className="text-signal">
              {MONTHLY_INR != null ? `₹${MONTHLY_INR.toLocaleString('en-IN')}/mo.` : 'Catalog price from the registry.'}
            </span>
          </>
        }
        description="Buy the dedicated-ip-addon SKU from the plan registry. The portal shows an address only after staff or an adapter write one on the service."
      />

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <Network className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What ships</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  One static IPv4 on an eligible service after fulfillment records it.
                  Checkout uses the registry list price. Destination tax is applied from the buyer country.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What you should do</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Buy the VPS or hosting plan you need.</li>
                  <li>Add the dedicated-ip-addon SKU at checkout.</li>
                  <li>Wait for fulfillment to record the address on the service.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>No free IPv6 block and no PTR editor claimed here.</li>
                  <li>No multi-city IP picker.</li>
                  <li>The address is not shown until fulfillment records it.</li>
                </ul>
              </PanelCardBody>
            </PanelCard>
          </div>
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
          <p className="mt-8 text-sm text-text-muted-v4">
            Questions: {CONTACT.email.support} · {CONTACT.phone.primary}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Link href="/vaulthost/checkout/?plan=dedicated-ip-addon" className="inline-flex items-center gap-2 text-sm text-signal">
              Buy static IPv4 <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
              VPS plans <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="text-sm text-text-muted-v4">
              Ask sales about static IPv4
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
