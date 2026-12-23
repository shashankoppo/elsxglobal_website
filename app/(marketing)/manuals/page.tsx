import Link from 'next/link'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { listPublicKbArticles } from '@/lib/content/kb-articles'
import { listAllPublicServices, listDocsLandings, listEnterpriseLandings } from '@/lib/seo/service-catalog'

export const metadata = catalogMetadata('/manuals')

export default function ManualsHubPage() {
  const services = listAllPublicServices()
  const enterprise = listEnterpriseLandings()
  const docs = listDocsLandings()
  const articles = listPublicKbArticles()
  return (
    <>
      <CatalogPage path="/manuals" />
      <section className="bg-ink text-text-primary-v4 pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold">Start here</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['/docs/', 'Documentation hub', 'Product, API, and partner notes in one place.'],
                ['/docs/api/', 'API manual', 'Public endpoints for VaultHost and partners.'],
                ['/docs/developer/', 'Developer manual', 'Client libraries and architecture notes.'],
                ['/docs/partner/', 'Partner manual', 'Reseller office, storefront, and API keys.'],
                ['/vaulthost/kb/', 'Knowledge base', 'Step-by-step customer guides.'],
                ['/sops/', 'Operating procedures', 'How buying, onboarding, and access work.'],
                ['/vaulthost/partner-api/', 'Partner API', 'HTTP reference for authorized partners.'],
              ].map(([href, label, blurb]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="block h-full rounded-2xl border border-hairline bg-ink-surface/40 p-5 hover:border-signal/40"
                  >
                    <p className="font-semibold text-signal">{label}</p>
                    <p className="mt-2 text-sm text-text-secondary-v4">{blurb}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold">Service manuals</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <li key={s.path}>
                  <Link
                    href={`${s.path}/`}
                    className="block rounded-xl border border-hairline px-4 py-3 text-sm hover:border-signal/40 hover:text-signal"
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold">Enterprise service manuals</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {enterprise.map((s) => (
                <li key={s.path}>
                  <Link
                    href={`${s.path}/`}
                    className="block rounded-xl border border-hairline px-4 py-3 text-sm hover:border-signal/40 hover:text-signal"
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold">Docs manuals</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {docs.map((s) => (
                <li key={s.path}>
                  <Link
                    href={`${s.path}/`}
                    className="block rounded-xl border border-hairline px-4 py-3 text-sm hover:border-signal/40 hover:text-signal"
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold">Knowledge base</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {articles.map((article) => (
                <li key={article.slug}>
                  <Link
                    href={`/vaulthost/kb/${article.slug}/`}
                    className="block rounded-2xl border border-hairline bg-ink-surface/40 p-5 hover:border-signal/40"
                  >
                    <p className="font-medium text-signal">{article.title}</p>
                    <p className="mt-2 text-sm text-text-secondary-v4">{article.excerpt}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
