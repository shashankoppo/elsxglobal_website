import type { Metadata } from 'next';
import { buildMetadata, buildBreadcrumbJsonLd, buildFaqJsonLd, buildServiceJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Pricing — Plan registry SKUs, INR + GST',
  description:
    'VaultHost catalog prices from the plan registry. INR list prices, tax at checkout follows the buyer billing country, local engineering support, and data sovereignty. Staff fulfillment until a node adapter is assigned.',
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
      'This page lists active paid SKUs from the plan registry. List prices are INR. Tax at checkout follows the buyer billing country. India buyers use the India GST profile. Non-India buyers use the destination VAT, GST, or sales-tax snapshot. Missing billing country uses the checkout default IN. Most SKUs sell monthly and annual cycles. Domain rows are one-year registrations.',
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
              'Plan-registry SKUs with INR list prices, buyer-country tax at checkout, local engineering support, and staff fulfillment until a node adapter is assigned.',
            path: '/vaulthost/pricing',
            category: 'Web Hosting',
          }),
        ]}
      />
      {children}
    </>
  );
}
