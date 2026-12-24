import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import { services as seoServices } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: seoServices.cybersecurity.title,
  description: seoServices.cybersecurity.description,
  path: '/cybersecurity',
  keywords: seoServices.cybersecurity.keywords,
});

export default function CybersecurityHubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
