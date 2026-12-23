import { notFound } from 'next/navigation'
import { ServiceLanding } from '@/components/seo/ServiceLanding'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'
import { getServiceLanding } from '@/lib/seo/service-catalog'

export function catalogMetadata(path: string) {
  return metadataForServicePath(path)
}

export function CatalogPage({ path }: { path: string }) {
  const service = getServiceLanding(path)
  if (!service) notFound()
  return (
    <>
      <ServiceSeo path={path} />
      <ServiceLanding service={service} />
    </>
  )
}
