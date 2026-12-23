import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildFaqJsonLd, buildServiceJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Pricing — Plan registry SKUs, INR + GST',
  description:
    'VaultHost catalog prices from the plan registry. INR list prices, GST at checkout, local engineering support, and data sovereignty. Staff fulfillment until a node adapter is assigned.',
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
      'This page lists active paid SKUs from the plan registry. List prices are INR. GST is applied at checkout on the India billing profile. Most SKUs sell monthly and annual cycles. Domain rows are one-year registrations.',
  },
  {
    question: 'Are VaultHost prices inclusive of GST?',
    answer:
      'List prices are shown in INR. GST is applied at checkout as required for Indian billing. Export services use the export tax profile and still settle in INR.',
  },
  {
    question: 'Is VaultHost a budget host?',
    answer:
      'VaultHost is premium India-first infrastructure. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support.',
  },
  {
    question: 'What happens after I pay?',
    answer:
      'Checkout creates the order. After the order is claimed, a hosting service row is written. Default fulfillment is staff-managed until a node adapter is assigned. Credentials appear on the portal after they are recorded.',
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
              'Plan-registry SKUs with INR list prices, GST at checkout, local engineering support, and staff fulfillment until a node adapter is assigned.',
            path: '/vaulthost/pricing',
            category: 'Web Hosting',
          }),
        ]}
      />
      {children}
    </>
  );
}
