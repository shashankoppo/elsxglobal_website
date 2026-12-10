import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildBreadcrumbJsonLd, buildServiceJsonLd, SITE_URL } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'VaultHost — Premium India-First Cloud & Managed Hosting',
  description:
    'VaultHost by ELSxGlobal — premium VPS, dedicated, WordPress, DNS, storage, tunnels, and AI gateway with INR+GST billing, data sovereignty, and local engineering support.',
  path: '/vaulthost',
  hashtagTopics: ['hosting', 'devops', 'security'],
  includeHashtagsInSocial: true,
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
          {
            '@context': 'https://schema.org',
            '@type': 'Brand',
            name: 'VaultHost',
            url: `${SITE_URL}/vaulthost`,
            logo: `${SITE_URL}/favicon.svg`,
          },
        ]}
      />
      {children}
    </>
  );
}
