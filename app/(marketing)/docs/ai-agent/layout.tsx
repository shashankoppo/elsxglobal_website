import type { Metadata } from 'next';
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page';

export const metadata: Metadata = metadataForServicePath('/docs/ai-agent');

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="/docs/ai-agent" />
      {children}
    </>
  );
}
