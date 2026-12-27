import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'Careers at ELSxGlobal — Engineering, Operations & Delivery',
  description:
    'Open roles are listed only when hiring. Send a general application through the published contact channels. Published offices are listed on /locations.',
  path: '/careers',
  keywords: [
    'ELSxGlobal careers',
    'Next.js jobs India',
    'AI architect jobs',
    'BPO operations careers',
    'cloud engineer jobs India',
    'EvolucentSphere careers',
  ],
});

export default function CareersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
