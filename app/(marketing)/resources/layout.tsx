import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'Resources — Published ELSxGlobal notes',
  description:
    'Published blog notes from ELSxGlobal. Whitepaper PDFs are not offered until a real file is attached.',
  path: '/resources',
  keywords: [
    'enterprise IT whitepapers',
    'cloud migration playbook',
    'AI transformation guide',
    'ERP selection framework',
    'cybersecurity checklist',
  ],
});

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
