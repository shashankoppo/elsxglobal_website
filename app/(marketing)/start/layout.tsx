import type { Metadata } from 'next'
import { buildMetadata } from '@/lib/metadata'

export const metadata: Metadata = buildMetadata({
  title: 'Start a software, website, or email project — scoped lead brief',
  description:
    'Send a project brief for custom software, websites, applications, VaultHost email, or hosting. Staff review the lead. A submit is not a signed contract.',
  path: '/start',
  keywords: [
    'start software project India',
    'website development brief',
    'application development lead',
    'VaultHost email project',
    'ELSxGlobal contract scoping',
  ],
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
