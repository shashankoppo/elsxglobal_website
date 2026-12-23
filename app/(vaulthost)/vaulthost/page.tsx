import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import VaultHostHomeContent from './vaulthost-home-content';

export const metadata: Metadata = buildMetadata({
  title: 'VaultHost — Premium India-First Hosting and Cloud Desks',
  description:
    'VaultHost by ELSxGlobal — premium managed hosting and signed-in cloud desks. Registry SKUs, INR plus GST checkout, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment, and local engineering support.',
  path: '/vaulthost',
  keywords: [
    'VaultHost',
    'managed hosting India',
    'VPS India INR',
    'dedicated server India',
    'INR GST hosting',
    'India cloud desks',
    'data sovereignty hosting',
    'local engineering support',
  ],
});

export default function VaultHostHomePage() {
  return <VaultHostHomeContent />;
}
