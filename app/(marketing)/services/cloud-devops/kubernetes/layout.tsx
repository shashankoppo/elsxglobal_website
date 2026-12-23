import type { Metadata } from 'next';
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page';

export const metadata: Metadata = metadataForServicePath('/services/cloud-devops/kubernetes');

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="/services/cloud-devops/kubernetes" />
      {children}
    </>
  );
}
