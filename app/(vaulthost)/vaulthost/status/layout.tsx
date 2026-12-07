import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'Platform Status — VaultHost',
  description: 'Illustrative VaultHost platform status snapshot. Live probe-backed status will replace this view post-launch.',
  keywords: ['VaultHost status', 'cloud status India', 'hosting uptime'],
  canonical: 'https://elsxglobal.com/vaulthost/status/',
  robots: { index: true, follow: true },
});

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
