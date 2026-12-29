import type { Metadata } from 'next';
import { VaultHostNavbar } from '@/components/navigation/vaulthost-navbar';
import { VaultHostFooter } from '@/components/navigation/vaulthost-footer';
import { ServiceExperienceHost } from '@/components/seo/ServiceExperienceHost';
import './vaulthost.css';

/**
 * Segment chrome only. Page titles use buildMetadata absolute titles
 * (… | VaultHost by ELSxGlobal) — do not set a competing title.template here.
 */
export const metadata: Metadata = {
  openGraph: {
    siteName: 'VaultHost by ELSxGlobal',
    locale: 'en_IN',
    type: 'website',
  },
};

export default function VaultHostSegmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VaultHostNavbar />
      <main className="vh-theme relative pt-16 bg-ink text-text-primary-v4 v4-page">
        {children}
        <ServiceExperienceHost />
      </main>
      <VaultHostFooter />
    </>
  );
}
