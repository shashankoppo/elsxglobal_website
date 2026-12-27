import type { Metadata } from 'next';
import { CONTACT } from '@/lib/contact';
import { buildMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildMetadata({
  title: 'Contact ELSxGlobal — Start Your Transformation Journey',
  description: `Get in touch with ELSxGlobal. Email ${CONTACT.email.general}. Offices are listed from the locations registry. Staff review inbound messages. A response clock is not published.`,
  path: '/contact',
  keywords: [
    'contact ELSxGlobal',
    'enterprise transformation consultation',
    'BPO services contact India',
    'KPO analytics inquiry',
    'VaultHost hosting signup',
    'software development company contact',
    'ESG consultancy inquiry',
    'business transformation consultation India',
    'contact EvolucentSphere',
  ],
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
