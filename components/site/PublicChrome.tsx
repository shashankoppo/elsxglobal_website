'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { WhatsAppButton } from '@/components/site/whatsapp-button';
import { ScrollToTop } from '@/components/ui/scroll-to-top';

// Secondary widgets load after the page itself.
const LeadDialog = dynamic(() => import('@/components/site/lead-dialog').then((m) => m.LeadDialog), { ssr: false });
const EnterpriseAssistant = dynamic(
  () => import('@/components/site/enterprise-assistant').then((m) => m.EnterpriseAssistant),
  { ssr: false },
);

export function PublicChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const resellerSite = pathname.startsWith('/r/') || pathname.startsWith('/access-login');
  const consoleSurface = pathname.startsWith('/admin') || pathname.startsWith('/portal');
  return (
    <>
      {children}
      {!resellerSite && (
        <>
          <LeadDialog />
          {!consoleSurface && <EnterpriseAssistant />}
          {!consoleSurface && <WhatsAppButton />}
          {!consoleSurface && <ScrollToTop />}
        </>
      )}
    </>
  );
}
