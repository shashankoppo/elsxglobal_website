import { notFound, redirect } from 'next/navigation'
import { PlanDetail } from '@/components/vaulthost/plan-detail'
import { getServiceLanding } from '@/lib/seo/service-catalog'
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
  const service = getServiceLanding(landing.path)
  if (!service) notFound()
  return (
    <>
      <ServiceSeo path={landing.path} />
      <PlanDetail plan={plan} service={service} />
    </>
  )
}
