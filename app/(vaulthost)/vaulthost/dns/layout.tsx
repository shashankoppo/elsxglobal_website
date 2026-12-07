import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'VaultDNS — Authoritative Anycast DNS | VaultHost',
  description: 'Manage authoritative DNS zones and records on VaultHost with API-first controls and Action Gateway safety tiers.',
  canonical: 'https://elsxglobal.com/vaulthost/dns/',
});

export default function DnsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
