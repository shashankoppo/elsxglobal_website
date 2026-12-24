import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';

const CANONICAL = 'https://www.elsxglobal.com/vaulthost/ssl/wildcard/';

const FAQS = [
  {
    question: 'Does VaultHost sell a wildcard certificate SKU?',
    answer:
      'No. ssl-dv-starter is a DV request SKU and does not include a wildcard price. Wildcard coverage is a staff request on a paid service that already has a domain.',
  },
  {
    question: 'Does the panel request cover every subdomain?',
    answer:
      'The issuance action asks the hosting panel for a certificate on the domain or hostname stored on the service. It does not pass a wildcard flag. Staff confirm whether a wildcard can be issued for that panel and DNS setup.',
  },
  {
    question: 'Can I add subdomains later without a new request?',
    answer:
      'Only after a wildcard certificate is actually installed for that zone. New labels are not covered by a single-host certificate. Ask staff before you assume coverage.',
  },
  {
    question: 'Does VaultDNS complete a DNS-01 challenge?',
    answer:
      'No. The DNS desk stores records for the signed-in account. Public answers still need registrar delegation. Certificate issuance is a separate panel or staff step.',
  },
];

export const metadata: Metadata = createMetadata({
  title: 'Wildcard certificates on VaultHost',
  description:
    'Wildcard coverage is a staff request on a paid service. VaultHost does not sell a wildcard SSL SKU and does not run DNS-01 on an anycast network.',
  keywords: ['wildcard certificate VaultHost', 'subdomain HTTPS India', 'staff-issued wildcard'],
  canonical: CANONICAL,
  breadcrumb: [
    { name: 'Home', url: 'https://www.elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://www.elsxglobal.com/vaulthost/' },
    { name: 'SSL', url: 'https://www.elsxglobal.com/vaulthost/ssl/' },
    { name: 'Wildcard', url: CANONICAL },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'Wildcard certificate notes',
    description:
      'Staff-requested wildcard coverage on a paid VaultHost service. No catalog wildcard SKU.',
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
      { name: 'Wildcard', url: CANONICAL },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'Wildcard certificate notes',
      description:
        'Staff-requested wildcard coverage on a paid VaultHost service. No catalog wildcard SKU.',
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
          eyebrow="Certificates · Wildcard"
          eyebrowIcon="shield"
          title={
            <>
              Wildcard coverage.{' '}
              <span className="text-signal">Staff request on a paid service.</span>
            </>
          }
          description="A wildcard certificate can cover one label under a zone after it is issued and installed. VaultHost does not sell a wildcard SKU, does not auto-issue wildcards from this page, and does not complete DNS-01 on an anycast network."
        />

        <div className="py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">What a wildcard is</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                A one-level wildcard is written for a zone such as example.com and covers names
                like www.example.com and api.example.com. It does not cover the apex by itself
                unless the issued certificate also lists the apex. Multi-level names such as
                sub.api.example.com need a different certificate. Those are certificate facts.
                They are not a VaultHost checkout offer.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">What ships here</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                The signed-in issuance action sends the service domain to the configured hosting
                panel. That call does not request a wildcard. If you need *.your-domain coverage,
                open support with the service id, the zone, and the hostnames you must serve.
                Staff confirm panel support, DNS, and install.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">DNS still separate</h2>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Each hostname still needs DNS. VaultDNS can store A, AAAA, CNAME, and TXT records
                after a DNS plan is on the account. Saving those records does not issue a
                certificate. Registrar nameserver delegation is still required for public answers.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h2 className="text-xl font-medium text-text-primary-v4 mb-3">How to ask</h2>
              <ol className="space-y-2 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Keep a paid service active with the zone on the row.</li>
                <li>Point the hostnames you will serve.</li>
                <li>Open Portal Support and ask for wildcard coverage.</li>
                <li>Wait for staff to confirm issuance and install. An empty request history means nothing was issued.</li>
              </ol>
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
              <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                Open support <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
