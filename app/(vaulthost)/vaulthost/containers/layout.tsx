import type { Metadata } from 'next';
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page';

export const metadata: Metadata = metadataForServicePath('/vaulthost/containers');

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="/vaulthost/containers" />
      {children}
    </>
  );
}
