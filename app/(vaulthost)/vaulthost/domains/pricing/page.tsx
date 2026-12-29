import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';
import { DomainPricingTable } from '@/components/domains/domain-pricing-table';
import { DomainToolPage } from '@/components/domains/domain-tool-page';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const faqs = [
  { question: 'Why can renewal cost more than registration?', answer: 'Registration is the first-year price. Renewals and any extra years use the renewal price shown for that extension.' },
  { question: 'What does the transfer price include?', answer: 'A transfer moves your domain to VaultHost and adds one year to its registration.' },
  { question: 'Do I get a discount for owning many domains?', answer: 'When volume or term discounts are running, they are listed under the price table and applied automatically at checkout.' },
];

export const metadata: Metadata = createMetadata({
  title: 'Domain Pricing — Registration, Renewal, and Transfer',
  description: 'Compare VaultHost domain registration, renewal, and transfer prices in INR and estimate your total cost.',
  keywords: ['domain pricing India', 'domain renewal price', 'domain transfer cost', 'VaultHost domains'],
  canonical: 'https://www.elsxglobal.com/vaulthost/domains/pricing/',
  breadcrumb: [
    { name: 'Home', url: 'https://elsxglobal.com/' },
    { name: 'VaultHost', url: 'https://elsxglobal.com/vaulthost/' },
    { name: 'Domains', url: 'https://elsxglobal.com/vaulthost/domains/' },
    { name: 'Pricing', url: 'https://www.elsxglobal.com/vaulthost/domains/pricing/' },
  ],
  faq: faqs,
});

export default function DomainPricingPage() {
  return (
    <DomainToolPage wide active="pricing" eyebrow="Domain pricing" title="Clear prices for every domain" description={`See what you pay to register, renew, and transfer. ${CATALOG_TAX_CARD_NOTE}.`} faqs={faqs}>
      <DomainPricingTable calculator />
    </DomainToolPage>
  );
}
