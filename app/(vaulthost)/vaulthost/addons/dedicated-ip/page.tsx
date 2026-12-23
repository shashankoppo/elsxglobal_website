import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { ArrowRight, Network } from 'lucide-react';

const FAQS = [
  {
    question: 'Is there a dedicated-ip SKU in the plan registry?',
    answer:
      'No. VPS plan features say static IPv4 is an add-on, but there is no dedicated-ip plan id and no published rupee price on this page. Ask sales or note the request on a hosting checkout if an extras row is active.',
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
  title: 'Static IPv4 add-on — no registry SKU, address after fulfillment | VaultHost',
  description:
    'VPS plans list static IPv4 as an add-on. VaultHost does not publish a dedicated-ip SKU or a rupee price. The portal shows an address only after fulfillment records one.',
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
    description: 'Optional static IPv4 on a hosting service. No catalog SKU and no published price.',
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
      description: 'Optional static IPv4 on a hosting service. No catalog SKU and no published price.',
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
            <span className="text-signal">No catalog price.</span>
          </>
        }
        description="VPS features list static IPv4 as an add-on. There is no dedicated-ip SKU in the plan registry, no published monthly fee, and no city inventory on this page. The portal shows an address only after staff or an adapter write one on the service."
      />

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <Network className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What ships</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Hosting services can carry an IP after provision. Checkout extras whose id looks
                  like static or dedicated-ip can mark that the order asked for an address.
                  Fulfillment still has to record the IP.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">What you should do</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Buy the VPS or hosting plan you need.</li>
                  <li>If checkout lists an active static IPv4 extra, select it there.</li>
                  <li>Otherwise write sales or Portal Support with the service id.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>No published rupee amount on this landing.</li>
                  <li>No free IPv6 block and no PTR editor claimed here.</li>
                  <li>No multi-city IP picker.</li>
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
