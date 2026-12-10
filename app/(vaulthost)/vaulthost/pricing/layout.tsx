import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildFaqJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'VaultHost Pricing — Premium Cloud Plans in INR',
  description:
    'Transparent VaultHost pricing in INR + GST. VPS, dedicated, shared, WordPress, and cloud plans — premium positioning with local support.',
  path: '/vaulthost/pricing',
  hashtagTopics: ['hosting'],
  includeHashtagsInSocial: true,
  keywords: [
    'VaultHost pricing',
    'VPS price India',
    'dedicated server price INR',
    'WordPress hosting cost India',
  ],
});

const FAQ = [
  {
    question: 'Are VaultHost prices inclusive of GST?',
    answer:
      'List prices are shown in INR; GST is applied at checkout as required for Indian billing.',
  },
  {
    question: 'Is VaultHost a budget host?',
    answer:
      'No. VaultHost is positioned as premium India-first infrastructure with local engineering support — not discount cloud.',
  },
];

export default function VaultHostPricingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'VaultHost', path: '/vaulthost' },
            { name: 'Pricing', path: '/vaulthost/pricing' },
          ]),
          buildFaqJsonLd(FAQ),
        ]}
      />
      {children}
    </>
  );
}
