import type { Metadata } from 'next'
import { Layers } from 'lucide-react'
import { JsonLd } from '@/components/seo/JsonLd'
import { ProductExplorer } from '@/components/vaulthost/interactive-kit'
import { VhButton, VhCta, VhHero, VhSection } from '@/components/vaulthost/kit'
import { planSummary } from '@/lib/platform/plan-copy'
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'
import { buildItemListJsonLd } from '@/lib/metadata'
import { getActivePlans } from '@/lib/platform/plan-registry'
import { listProductLandings } from '@/lib/seo/product-landings'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'

export const metadata: Metadata = metadataForServicePath('/vaulthost/plans')

export default function PlansHubPage() {
  const landings = listProductLandings()
  const plans = new Map(getActivePlans().map((plan) => [plan.id, plan]))
  const items = landings.map((landing) => {
    const plan = plans.get(landing.planId)
    return {
      group: landing.categoryLabel,
      name: plan?.name ?? landing.headline,
      body: plan ? planSummary(plan) : landing.headline,
      href: `${landing.path}/`,
      price: plan?.category === 'ssl' ? landing.priceLabel.replace('/ mo', '/ yr') : landing.priceLabel,
    }
  })

  return (
    <div className="v4-page bg-ink min-h-screen">
      <ServiceSeo path="/vaulthost/plans" />
      <JsonLd
        data={buildItemListJsonLd({
          name: 'VaultHost plans',
          path: '/vaulthost/plans',
          items: landings.map((item) => ({ name: item.title, path: item.path })),
        })}
      />
      <VhHero
        eyebrow="All plans"
        icon={Layers}
        title={<>Explore every <span className="text-signal">VaultHost plan.</span></>}
        description={`Hosting, domains, and cloud services priced in INR. ${CATALOG_TAX_CARD_NOTE}.`}
        actions={<><VhButton href="/vaulthost/pricing/">Compare pricing</VhButton><VhButton href="/vaulthost/services/" secondary>Browse services</VhButton></>}
      />
      <VhSection>
        <ProductExplorer items={items} />
      </VhSection>
      <VhCta title="Not sure which plan fits?" body="Tell us about your project and our team will recommend a plan." primary={{ href: '/contact/', label: 'Talk to sales' }} secondary={{ href: '/vaulthost/compare/', label: 'Compare plans' }} />
    </div>
  )
}