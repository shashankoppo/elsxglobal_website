'use client';

import { usePathname } from 'next/navigation';
import { LeadDialog } from '@/components/site/lead-dialog';
import { WhatsAppButton } from '@/components/site/whatsapp-button';
import { EnterpriseAssistant } from '@/components/site/enterprise-assistant';
import { ScrollToTop } from '@/components/ui/scroll-to-top';

export function PublicChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const resellerSite = pathname.startsWith('/r/');
  return (
    <>
      {children}
      {!resellerSite && (
        <>
          <LeadDialog />
          <EnterpriseAssistant />
          <WhatsAppButton />
          <ScrollToTop />
        </>
      )}
    </>
  );
}
