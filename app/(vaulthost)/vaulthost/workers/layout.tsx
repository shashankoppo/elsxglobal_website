import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'VaultWorkers — Serverless Edge Compute at regional Global Locations',
  description:
    'Run JavaScript, TypeScript, Python, and Rust functions at the edge in after the server is provisioned latency across regional global locations with zero cold starts and 100K free requests/day.',
  path: '/vaulthost/workers',
  keywords: [
    'VaultWorkers',
    'serverless edge functions',
    'zero cold start edge compute',
    'VaultHost workers pricing',
  ],
});

export default function WorkersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
