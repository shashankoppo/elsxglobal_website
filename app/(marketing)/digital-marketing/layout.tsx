import type { Metadata } from 'next'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'

export const metadata: Metadata = metadataForServicePath('/digital-marketing')

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceSeo path="/digital-marketing" />
      {children}
    </>
  )
}
