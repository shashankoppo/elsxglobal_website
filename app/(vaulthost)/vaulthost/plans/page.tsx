import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { JsonLd } from '@/components/seo/JsonLd'
import { PageHeroV4 } from '@/components/ui/page-hero-v4'
import { PanelCard } from '@/components/ui/panel-card'
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'
import { buildItemListJsonLd } from '@/lib/metadata'
import { getActivePlans } from '@/lib/platform/plan-registry'
import { listProductLandings } from '@/lib/seo/product-landings'
import { ServiceSeo, metadataForServicePath } from '@/lib/seo/service-page'

export const metadata: Metadata = metadataForServicePath('/vaulthost/plans')

export default function PlansHubPage() {
  const landings = listProductLandings()
  const groups = Array.from(
    landings.reduce((map, landing) => {
      const plan = getActivePlans().find((item) => item.id === landing.planId)
      const key = plan?.category ?? 'other'
      const list = map.get(key) ?? []
      list.push(landing)
      map.set(key, list)
      return map
    }, new Map<string, typeof landings>())
  )

  return (
    <div className="v4-page bg-ink min-h-screen pb-16">
      <ServiceSeo path="/vaulthost/plans" />
      <JsonLd
        data={buildItemListJsonLd({
          name: 'VaultHost plans',
          path: '/vaulthost/plans',
          items: landings.map((item) => ({ name: item.title, path: item.path })),
        })}
      />
      <PageHeroV4
        eyebrow="All plans"
        eyebrowIcon="server"
        title={
          <>
            Explore every{' '}
            <span className="text-signal">VaultHost plan.</span>
          </>
        }
        description={`Hosting, domains, and cloud services priced in INR. ${CATALOG_TAX_CARD_NOTE}.`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/vaulthost/pricing/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm">
            Compare pricing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/vaulthost/services/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm">
            Browse services
          </Link>
        </div>
      </PageHeroV4>

      {groups.map(([category, items]) => (
        <section key={category} className="border-t border-hairline py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <h2 className="text-2xl font-semibold text-text-primary-v4">{items[0]?.categoryLabel ?? category}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <Link key={item.path} href={`${item.path}/`} className="block h-full">
                  <PanelCard className="h-full p-5 space-y-3 hover:border-signal/30">
                    <h3 className="text-lg font-semibold text-text-primary-v4">{item.headline}</h3>
                    <p className="text-sm text-text-secondary-v4">{item.priceLabel}</p>
                    <p className="text-sm text-signal inline-flex items-center gap-1">
                      View plan <ArrowRight className="h-4 w-4" />
                    </p>
                  </PanelCard>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
