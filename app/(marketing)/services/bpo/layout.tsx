import type { Metadata } from 'next'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'

export const metadata: Metadata = metadataForServicePath('/services/bpo')

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="/services/bpo" />
      {children}
    </>
  )
}
