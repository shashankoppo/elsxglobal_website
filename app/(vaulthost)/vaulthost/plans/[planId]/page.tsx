import { notFound, redirect } from 'next/navigation'
import { DedicatedServicePage } from '@/components/seo/DedicatedServicePage'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'
import { getPlan } from '@/lib/platform/plan-registry'
import { getProductLandingByPlanId, listPlanStaticParams, publicPathForPlan } from '@/lib/seo/product-landings'

export const dynamicParams = false

export function generateStaticParams() {
  return listPlanStaticParams()
}

export function generateMetadata({ params }: { params: { planId: string } }) {
  const plan = getPlan(params.planId)
  if (!plan) return metadataForServicePath('/vaulthost/plans')
  return metadataForServicePath(publicPathForPlan(plan))
}

export default function PlanLandingPage({ params }: { params: { planId: string } }) {
  const plan = getPlan(params.planId)
  if (!plan || plan.is_active === false) notFound()
  if (plan.category === 'domains') redirect(`${publicPathForPlan(plan)}/`)
  const landing = getProductLandingByPlanId(plan.id)
  if (!landing) notFound()
  return (
    <>
      <ServiceSeo path={landing.path} />
      <DedicatedServicePage path={landing.path} />
    </>
  )
}
