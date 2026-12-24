import type { Metadata } from 'next';
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page';
import DocsHubPageClient from './docs-client';

export const metadata: Metadata = metadataForServicePath('/docs');

export default function DocsHubPage() {
  return (
    <>
      <ServiceSeo path="/docs" />
      <DocsHubPageClient />
    </>
  );
}
