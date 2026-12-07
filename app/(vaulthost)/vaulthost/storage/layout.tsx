import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'VaultR2 Storage — S3-Compatible Object Storage | VaultHost',
  description: 'S3-compatible object storage with transparent INR pricing and API/MCP management via VaultHost.',
  canonical: 'https://elsxglobal.com/vaulthost/storage/',
});

export default function StorageLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
