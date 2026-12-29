import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildFaqJsonLd, buildServiceJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Pricing — Hosting, VPS, domains and cloud in INR',
  description:
    'Compare VaultHost hosting, VPS, domain, and cloud pricing in INR. Tax follows your billing country at checkout, with local engineering support.',
  path: '/vaulthost/pricing',
  keywords: [
    'VaultHost pricing',
    'VPS price India',
    'dedicated server price INR',
    'INR GST hosting India',
    'VaultHost plan registry',
  ],
});

const FAQ = [
  {
    question: 'How is VaultHost pricing structured?',
    answer:
      'Prices are listed in INR. Most plans offer monthly and annual billing, and domains are priced per year. Tax is calculated at checkout based on your billing country.',
  },
  {
    question: 'Are VaultHost prices inclusive of GST?',
    answer:
      'List prices are shown in INR. India GST applies on the India billing profile. Non-India buyers use destination tax and can be charged in the buyer currency. Automated foreign remittance is not shipped.',
  },
  {
    question: 'Is VaultHost a budget host?',
    answer:
      'VaultHost is premium India-first infrastructure. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support.',
  },
  {
    question: 'What happens after I pay?',
    answer:
      'Your service is created after payment. Setup is staff-managed unless automated provisioning is assigned, and your access details appear in the portal.',
  },
  {
    question: 'Is there a money-back guarantee?',
    answer:
      'VaultHost orders are non-refundable once placed. Contact sales before purchase if you need help sizing.',
  },
  {
    question: 'What payment methods do you accept?',
    answer:
      'PCI-DSS compliant payment processing is via Razorpay, including cards, net banking, and wallets. UPI, wallet credits, and bank transfer stay available when checkout shows them.',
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
            name: 'VaultHost plan catalog',
            description:
              'Hosting, domains, and cloud services priced in INR with local engineering support.',
            path: '/vaulthost/pricing',
            category: 'Web Hosting',
          }),
        ]}
      />
      {children}
    </>
  );
}
