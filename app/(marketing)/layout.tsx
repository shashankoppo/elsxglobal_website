import type { Metadata } from 'next';
import { EnterpriseNavbarV4 } from '@/components/navigation/enterprise-navbar-v4';
import { EnterpriseFooterV4 } from '@/components/navigation/enterprise-footer-v4';
import { CommandPalette } from '@/components/site/command-palette';
import { getClaim } from '@/lib/claims';
import { hashtagsAsKeywords } from '@/lib/seo/hashtags';

const countries = getClaim('countries')?.value ?? '40+';

export const metadata: Metadata = {
  title: {
    default: 'ELSxGlobal — Enterprise IT, AI & Cloud Solutions',
    template: '%s | ELSxGlobal',
  },
  description: `Enterprise IT services, AI integration, BPO/KPO, cloud infrastructure, and digital transformation by EvolucentSphere Pvt. Ltd. Serving ${countries} countries from India.`,
  keywords: [
    'ELSxGlobal',
    'enterprise IT India',
    'AI solutions',
    'VaultHost',
    ...hashtagsAsKeywords(['software', 'ai', 'bpo']),
  ],
  openGraph: {
    siteName: 'ELSxGlobal',
    locale: 'en_IN',
    type: 'website',
  },
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <EnterpriseNavbarV4 />
      <main className="relative pt-16 bg-ink text-text-primary-v4 v4-page">
        {children}
      </main>
      <EnterpriseFooterV4 />
      <CommandPalette />
    </>
  );
}
