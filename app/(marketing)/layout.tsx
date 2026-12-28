import type { Metadata } from 'next';
import { EnterpriseNavbarV4 } from '@/components/navigation/enterprise-navbar-v4';
import { EnterpriseFooterV4 } from '@/components/navigation/enterprise-footer-v4';
import { CommandPalette } from '@/components/site/command-palette';
import { getClaim } from '@/lib/claims';
import { ServiceExperienceHost } from '@/components/seo/ServiceExperienceHost';

const countries = getClaim('countries')?.value ?? '40+';

/**
 * Segment chrome + default description. Page titles come from buildMetadata
 * absolute titles — avoid a second title.template that fights root/page.
 */
export const metadata: Metadata = {
  description: `Enterprise IT services, AI integration, BPO/KPO, cloud infrastructure, and digital transformation by EvolucentSphere Pvt. Ltd. Serving ${countries} countries from India.`,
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
        <ServiceExperienceHost />
      </main>
      <EnterpriseFooterV4 />
      <CommandPalette />
    </>
  );
}
