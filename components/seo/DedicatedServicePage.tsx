import { notFound } from 'next/navigation'
import { ServiceLanding } from '@/components/seo/ServiceLanding'
import { getServiceLanding } from '@/lib/seo/service-catalog'

export function DedicatedServicePage({ path }: { path: string }) {
  const service = getServiceLanding(path)
  if (!service) notFound()
  return <ServiceLanding service={service} />
}
