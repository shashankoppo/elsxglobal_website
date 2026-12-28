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
          name: 'VaultHost SKU catalog',
          path: '/vaulthost/plans',
          items: landings.map((item) => ({ name: item.title, path: item.path })),
        })}
      />
      <PageHeroV4
        eyebrow="Plan registry"
        eyebrowIcon="server"
        title={
          <>
            Every active SKU.{' '}
            <span className="text-signal">A dedicated page, price, and desk.</span>
          </>
        }
        description={`This catalog lists every active plan-registry SKU. Domain TLDs open /vaulthost/domains/{tld}. Other SKUs open /vaulthost/plans/{planId}. Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. Default fulfillment is staff-managed until a node adapter is assigned.`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/vaulthost/pricing/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm">
            Compare list prices <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/vaulthost/services/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm">
            Product family landings
          </Link>
        </div>
      </PageHeroV4>

      {groups.map(([category, items]) => (
        <section key={category} className="border-t border-hairline py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <h2 className="text-2xl font-semibold capitalize text-text-primary-v4">{category.replace(/_/g, ' ')}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <Link key={item.path} href={`${item.path}/`} className="block h-full">
                  <PanelCard className="h-full p-5 space-y-3 hover:border-signal/30">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{item.planId}</p>
                    <h3 className="text-lg font-semibold text-text-primary-v4">{item.title}</h3>
                    <p className="text-sm text-text-secondary-v4">{item.priceLabel}</p>
                    <p className="text-sm text-signal inline-flex items-center gap-1">
                      Open dedicated page <ArrowRight className="h-4 w-4" />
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
