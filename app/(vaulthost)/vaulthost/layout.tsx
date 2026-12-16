import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildServiceJsonLd, buildVaultHostSoftwareJsonLd, SITE_URL } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Premium India-First Cloud & Managed Hosting',
  description:
    'VaultHost by ELSxGlobal — premium VPS, dedicated, WordPress, DNS, storage, tunnels, and AI gateway with INR+GST billing, data sovereignty, and local engineering support.',
  path: '/vaulthost',
  keywords: [
    'VaultHost',
    'managed hosting India',
    'VPS India',
    'dedicated server India',
    'WordPress hosting',
    'INR GST hosting',
  ],
});

export default function VaultHostLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'VaultHost', path: '/vaulthost' },
          ]),
          buildServiceJsonLd({
            name: 'VaultHost Managed Cloud',
            description:
              'Premium managed hosting and cloud infrastructure with INR+GST billing.',
            path: '/vaulthost',
            category: 'Cloud Hosting',
          }),
          buildVaultHostSoftwareJsonLd(),
          {
            '@context': 'https://schema.org',
            '@type': 'Brand',
            name: 'VaultHost',
            url: `${SITE_URL}/vaulthost`,
            logo: `${SITE_URL}/logo.svg`,
          },
        ]}
      />
      {children}
    </>
  );
}
