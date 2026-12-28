import type { Metadata } from 'next'
import { buildMetadata } from '@/lib/metadata'

export const metadata: Metadata = buildMetadata({
  title: 'Why VaultHost and ELSxGlobal — operating model versus typical alternatives',
  description:
    'Compare VaultHost and ELSxGlobal operating models with typical hyperscaler self-serve, suite mailbox products, and template agencies. No competitor price table and no unsourced SLA.',
  path: '/why-vaulthost',
  keywords: [
    'why VaultHost',
    'India hosting operating model',
    'email hosting after credentials',
    'custom software versus template agency',
    'ELSxGlobal delivery',
  ],
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
