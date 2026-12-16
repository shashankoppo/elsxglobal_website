import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'Insights — architecture, hosting, partners & compliance',
  description:
    'ELSxGlobal and VaultHost articles on INR+GST billing, atomic order claim, dual-track reseller ledger, ISO 27001-aligned controls, and honest fulfillment.',
  path: '/blog',
  keywords: [
    'ELSxGlobal blog',
    'VaultHost architecture',
    'INR GST hosting India',
    'reseller ledger',
    'ISO 27001-aligned',
  ],
});

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
