import { Metadata } from 'next';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { DomainToolPage } from '@/components/domains/domain-tool-page';
import { TransferRequestForm } from '@/components/domains/transfer-request-form';
import { hostingSubTiers } from '@/lib/data/hosting-tiers-extended';

const data = hostingSubTiers['domains-transfer'];

export const metadata: Metadata = createMetadata({
  title: data.metaTitle,
  description: data.metaDescription,
  keywords: data.keywords,
  canonical: data.canonical,
  breadcrumb: [
    { name: 'Home', url: 'https://elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://elsxglobal.com/vaulthost/' },
    { name: 'Domains', url: 'https://elsxglobal.com/vaulthost/domains/' },
    { name: 'Transfer', url: data.canonical },
  ],
  faq: data.faqs,
  serviceSchema: {
    name: data.serviceSchemaName,
    description: data.serviceSchemaDescription,
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: data.category,
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: data.canonical,
    breadcrumb: [
      { name: 'Home', url: 'https://elsxglobal.com/' },
      { name: 'VaultHost', url: 'https://elsxglobal.com/vaulthost/' },
      { name: 'Domains', url: 'https://elsxglobal.com/vaulthost/domains/' },
      { name: 'Transfer', url: data.canonical },
    ],
    faq: data.faqs,
    serviceSchema: {
      name: data.serviceSchemaName,
      description: data.serviceSchemaDescription,
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: data.category,
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}
      <DomainToolPage active="transfer" eyebrow="Domain transfer" title={data.heroTitle} description={data.heroDescription} faqs={data.faqs}>
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <TransferRequestForm />
          <aside className="rounded-2xl border border-hairline p-5 h-fit">
            <h2 className="font-medium text-text-primary-v4">Before you start</h2>
            <ol className="mt-4 space-y-4">
              {[
                ['Unlock the domain', 'Turn off the transfer lock at your current registrar.'],
                ['Get the transfer code', 'Request the authorization code from your current registrar.'],
                ['Check your contact email', 'You may need to approve the transfer by email.'],
                ['Keep DNS unchanged', 'Leave nameservers as they are until the transfer completes.'],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-signal/15 text-xs font-semibold text-signal">{i + 1}</span>
                  <div>
                    <p className="text-sm font-medium text-text-primary-v4">{title}</p>
                    <p className="text-xs text-text-secondary-v4">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </DomainToolPage>
    </>
  );
}
