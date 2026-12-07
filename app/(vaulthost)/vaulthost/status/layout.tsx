import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'Platform Status — VaultHost',
  description: 'Live VaultHost platform status from deployment probes — app health, auth, database, and API contract checks.',
  keywords: ['VaultHost status', 'cloud status India', 'hosting uptime'],
  canonical: 'https://elsxglobal.com/vaulthost/status/',
  robots: { index: true, follow: true },
});

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
