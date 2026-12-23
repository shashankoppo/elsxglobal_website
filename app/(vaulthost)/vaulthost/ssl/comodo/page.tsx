import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';

const CANONICAL = 'https://www.elsxglobal.com/vaulthost/ssl/comodo/';

const FAQS = [
  {
    question: 'Can I buy an organization-validated certificate on this page?',
    answer:
      'No. There is no OV or EV SKU in the plan registry and no checkout on this URL. Ask sales or support after a paid hosting service exists.',
  },
  {
    question: 'Does domain issuance include company validation?',
    answer:
      'The panel request issues a domain certificate for the hostname on the service. Company identity checks, legal paperwork, and longer validation windows are a staff process when they are offered for your case.',
  },
  {
    question: 'Is a warranty published here?',
    answer:
      'No warranty amount, seal, or issuance SLA is published on this landing. Staff confirm commercial terms if a validated certificate is sourced for your service.',
  },
  {
    question: 'How long does validation take?',
    answer:
      'This page does not publish a day count. Timing depends on the documents staff request and on the issuer they use for that order.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Organization-validated certificates on VaultHost',
  description:
    'Organization and extended validation are staff requests. VaultHost does not sell an OV or EV SKU on this page and does not publish a CA warranty table.',
  keywords: ['organization validated certificate', 'staff issued TLS India', 'VaultHost certificates'],
  canonical: CANONICAL,
  breadcrumb: [
    { name: 'Home', url: 'https://www.elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
    { name: 'SSL', url: 'https://www.elsxglobal.com/vaulthost/ssl/' },
    { name: 'Organization validation', url: CANONICAL },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'Organization-validated certificate notes',
    description:
      'Staff-requested organization or extended validation on a paid VaultHost service. No catalog OV or EV SKU.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'SSL Certificates',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: CANONICAL,
    breadcrumb: [
      { name: 'Home', url: 'https://www.elsxglobal.com/' },
      { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
      { name: 'SSL', url: 'https://www.elsxglobal.com/vaulthost/ssl/' },
      { name: 'Organization validation', url: CANONICAL },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'Organization-validated certificate notes',
      description:
        'Staff-requested organization or extended validation on a paid VaultHost service. No catalog OV or EV SKU.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'SSL Certificates',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <div className="v4-page bg-ink min-h-screen pb-24">
        <PageHeroV4
          eyebrow="Certificates · Organization validation"
          eyebrowIcon="shield"
          title={
            <>
              Company-validated certificates.{' '}
              <span className="text-signal">Staff request, not a catalog SKU.</span>
            </>
          }
          description="Organization validation and extended validation check the legal identity behind a hostname. VaultHost does not sell those certificates from this page, does not show a site seal, and does not publish issuance days or warranty amounts."
        />

        <div className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">What ships for most services</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                The hosting-panel request issues a domain certificate for the name stored on the
                service. That path checks control of the hostname. It does not collect company
                registration papers and it does not change the browser chrome to show a legal name.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">When to ask staff</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                If a counterparty, auditor, or internal policy requires organization or extended
                validation, open support or sales with the service id, the legal entity name, and
                the hostnames. Staff confirm whether that certificate can be sourced and installed
                on the service. A reply is a scope, not an automatic checkout.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Documents and install</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Validated certificates need identity documents and a working hostname. Install is
                on the paid service after issuance. This landing does not upload a certificate,
                does not store a private key, and does not offer a hardware key vault.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">Billing</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Hosting plans bill in INR plus GST from the plan registry. A validated certificate,
                if staff source one, is quoted then. This page does not list an annual rupee
                amount. Orders remain subject to the published refund policy.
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
              Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href="/vaulthost/ssl/" className="inline-flex items-center gap-2 text-sm text-signal">
                Certificate landing <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                Contact sales <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
