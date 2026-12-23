import Link from 'next/link'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { JsonLd } from '@/components/seo/JsonLd'
import { buildItemListJsonLd } from '@/lib/metadata'
import { listAllPublicServices } from '@/lib/seo/service-catalog'

export const metadata = catalogMetadata('/vaulthost/services')

export default function VaultHostServicesHubPage() {
  const services = listAllPublicServices()
  const groups = ['compute', 'data', 'network', 'ai', 'platform', 'channel', 'knowledge'] as const
  return (
    <>
      <JsonLd
        data={buildItemListJsonLd({
          name: 'VaultHost services',
          path: '/vaulthost/services',
          items: services.map((s) => ({ name: s.title, path: s.path })),
        })}
      />
      <CatalogPage path="/vaulthost/services" />
      <section className="bg-ink text-text-primary-v4 pb-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {groups.map((group) => {
            const items = services.filter((s) => s.group === group)
            if (!items.length) return null
            return (
              <div key={group} className="space-y-3">
                <h2 className="text-xl font-semibold capitalize">{group}</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {items.map((item) => (
                    <li key={item.path} className="rounded-xl border border-hairline p-4">
                      <Link href={`${item.path}/`} className="font-medium text-signal">
                        {item.title}
                      </Link>
                      <p className="text-sm text-text-secondary-v4 mt-1">{item.intro}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
