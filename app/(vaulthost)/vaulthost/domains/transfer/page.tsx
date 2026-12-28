import { Metadata } from 'next';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { HostingSubTierPage } from '@/components/hosting/extended-pages';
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
      <HostingSubTierPage data={data} />
      <TransferRequestForm />
    </>
  );
}
