import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { JsonLd } from '@/components/seo/JsonLd'
import { buildItemListJsonLd } from '@/lib/metadata'
import { listAllPublicServices } from '@/lib/seo/service-catalog'

export const metadata = catalogMetadata('/vaulthost/services')

const GROUP_LABELS: Record<string, string> = {
  compute: 'Compute',
  data: 'Data',
  network: 'Network and security',
  ai: 'AI',
  platform: 'Platform',
  channel: 'Partners and deal rooms',
  knowledge: 'Guides',
}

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
      <section className="bg-ink text-text-primary-v4 pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {groups.map((group) => {
            const items = services.filter((s) => s.group === group)
            if (!items.length) return null
            return (
              <div key={group} className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <h2 className="text-2xl font-semibold">{GROUP_LABELS[group]}</h2>
                  <p className="text-xs uppercase tracking-[0.16em] text-text-muted-v4">{items.length} products</p>
                </div>
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((item) => (
                    <li key={item.path}>
                      <Link
                        href={`${item.path}/`}
                        className="group flex h-full flex-col rounded-2xl border border-hairline bg-ink-surface/40 p-5 transition hover:border-signal/40 hover:bg-ink-surface"
                      >
                        <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{item.eyebrow}</p>
                        <h3 className="mt-2 text-lg font-semibold group-hover:text-signal">{item.title}</h3>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{item.intro}</p>
                        <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                          Open page
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      </Link>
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
