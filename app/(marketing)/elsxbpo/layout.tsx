import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'ELSxBPO — RPA & AI-Augmented Business Process Outsourcing',
  description:
    'RPA deployment, contact-center hours scoped per engagement, OCR document processing, workflow orchestration, and finance BPO.',
  path: '/elsxbpo',
  keywords: [
    'ELSxBPO',
    'AI-augmented BPO India',
    'RPA automation services',
    'contact center outsourcing',
    'document OCR processing',
    'finance accounting BPO',
  ],
});

export default function ElsxBPOLayout({ children }: { children: React.ReactNode }) {
  return children;
}
