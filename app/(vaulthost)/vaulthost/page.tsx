import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import VaultHostHomeContent from './vaulthost-home-content';

export const metadata: Metadata = buildMetadata({
  title: 'VaultHost — Domains, Hosting, and Cloud in India',
  description:
    'VaultHost by ELSxGlobal offers domains, VPS, web hosting, business email, and cloud services in India with INR plus GST billing and local engineering support.',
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
