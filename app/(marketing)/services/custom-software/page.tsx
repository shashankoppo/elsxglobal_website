import type { Metadata } from 'next'
import { DedicatedServicePage } from '@/components/seo/DedicatedServicePage'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'

export const metadata: Metadata = metadataForServicePath('/services/custom-software')

export default function Page() {
  return (
    <>
      <ServiceSeo path="/services/custom-software" />
      <DedicatedServicePage path="/services/custom-software" />
    </>
  )
}
