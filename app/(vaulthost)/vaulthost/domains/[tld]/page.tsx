import { notFound } from 'next/navigation'
import { DedicatedServicePage } from '@/components/seo/DedicatedServicePage'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'
import { getDomainPlanByTldParam, getProductLandingByPlanId, listTldStaticParams, publicPathForPlan } from '@/lib/seo/product-landings'

export const dynamicParams = false

export function generateStaticParams() {
  return listTldStaticParams()
}

export function generateMetadata({ params }: { params: { tld: string } }) {
  const plan = getDomainPlanByTldParam(params.tld)
  if (!plan) return metadataForServicePath('/vaulthost/domains')
  return metadataForServicePath(publicPathForPlan(plan))
}

export default function TldLandingPage({ params }: { params: { tld: string } }) {
  const plan = getDomainPlanByTldParam(params.tld)
  if (!plan) notFound()
  const landing = getProductLandingByPlanId(plan.id)
  if (!landing) notFound()
  return (
    <>
      <ServiceSeo path={landing.path} />
      <DedicatedServicePage path={landing.path} />
    </>
  )
}
