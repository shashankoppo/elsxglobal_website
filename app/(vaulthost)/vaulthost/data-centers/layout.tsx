import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'Data Centers — India-First Cloud Regions | VaultHost',
  description: 'VaultHost data center regions with India-first presence, ISO 27001-aligned practices, and transparent INR billing.',
  keywords: ['data centers India', 'Mumbai cloud region', 'VaultHost PoP', 'India hosting DC'],
  canonical: 'https://elsxglobal.com/vaulthost/data-centers/',
});

export default function DataCentersLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
