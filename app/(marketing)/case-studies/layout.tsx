import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'Solution briefs — industry patterns without theater',
  description:
    'Honest VaultHost and ELSxGlobal solution briefs: INR+GST hosting, reseller ledger, dual-control ops, first-party analytics. No invented client logos or fake ROI.',
  path: '/case-studies',
  keywords: [
    'VaultHost solution briefs',
    'India INR GST hosting',
    'reseller dual-track ledger',
    'ISO 27001-aligned operations',
  ],
});

export default function CaseStudiesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
