import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildFaqJsonLd, buildServiceJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Pricing — Premium Cloud Plans in INR',
  description:
    'Transparent VaultHost pricing in INR + GST. Shared, VPS, dedicated, WordPress, and cloud plans — premium India-first infrastructure with local support. PAYG and 1/6/12-month billing.',
  path: '/vaulthost/pricing',
  keywords: [
    'VaultHost pricing',
    'VPS price India',
    'dedicated server price INR',
    'WordPress hosting cost India',
    'cloud hosting pricing India',
  ],
});

const FAQ = [
  {
    question: 'How is VaultHost pricing structured?',
    answer:
      'Transparent INR list prices with GST at checkout. Shared, VPS, dedicated, WordPress, and cloud tiers with PAYG (hourly) and 1/6/12-month cycles.',
  },
  {
    question: 'Are VaultHost prices inclusive of GST?',
    answer:
      'List prices are shown in INR; GST is applied at checkout as required for Indian billing.',
  },
  {
    question: 'Is VaultHost a budget host?',
    answer:
      'No. VaultHost is premium India-first infrastructure with local engineering support — not discount cloud.',
  },
  {
    question: 'Is there a money-back guarantee?',
    answer:
      'No. VaultHost orders are non-refundable once placed. Contact sales before purchase if you need help sizing.',
  },
  {
    question: 'What payment methods do you accept?',
    answer:
      'Razorpay (cards, net banking, wallets), UPI, wallet credits, and bank transfer (NEFT/IMPS).',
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
          buildServiceJsonLd({
            name: 'VaultHost Hosting Plans',
            description:
              'Enterprise hosting plans with transparent INR pricing — shared, VPS, cloud, dedicated, and WordPress.',
            path: '/vaulthost/pricing',
            category: 'Web Hosting',
          }),
        ]}
      />
      {children}
    </>
  );
}
