import type { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';

export const metadata: Metadata = createMetadata({
  title: 'VaultTunnel — Secure Ingress Tunnels | VaultHost',
  description: 'Create and manage secure VaultTunnel ingress endpoints with Action Gateway controls.',
  canonical: 'https://elsxglobal.com/vaulthost/tunnel/',
});

export default function TunnelLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
