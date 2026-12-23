import Link from 'next/link'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { KB_ARTICLES } from '@/lib/content/kb-articles'
import { listAllPublicServices, listDocsLandings, listEnterpriseLandings } from '@/lib/seo/service-catalog'

export const metadata = catalogMetadata('/manuals')

export default function ManualsHubPage() {
  const services = listAllPublicServices()
  const enterprise = listEnterpriseLandings()
  const docs = listDocsLandings()
  return (
    <>
      <CatalogPage path="/manuals" />
      <section className="bg-ink text-text-primary-v4 pb-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Start here</h2>
            <ul className="grid gap-3 sm:grid-cols-2 text-sm">
              {[
                ['/docs/', 'Documentation hub'],
                ['/docs/api/', 'API manual'],
                ['/docs/developer/', 'Developer manual'],
                ['/docs/partner/', 'Partner manual'],
                ['/vaulthost/downloads/', 'SDK and module kits'],
                ['/vaulthost/kb/', 'Knowledge base'],
                ['/sops/', 'Operating procedures'],
                ['/vaulthost/partner-api/', 'Partner API'],
              ].map(([href, label]) => (
                <li key={href} className="rounded-xl border border-hairline p-4">
                  <Link href={href} className="text-signal underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Service manuals</h2>
            <ul className="grid gap-2 sm:grid-cols-2 text-sm">
              {services.map((s) => (
                <li key={s.path}>
                  <Link href={`${s.path}/`} className="text-signal underline">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Enterprise service manuals</h2>
            <ul className="grid gap-2 sm:grid-cols-2 text-sm">
              {enterprise.map((s) => (
                <li key={s.path}>
                  <Link href={`${s.path}/`} className="text-signal underline">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Docs manuals</h2>
            <ul className="grid gap-2 sm:grid-cols-2 text-sm">
              {docs.map((s) => (
                <li key={s.path}>
                  <Link href={`${s.path}/`} className="text-signal underline">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Knowledge base</h2>
            <ul className="space-y-2 text-sm">
              {KB_ARTICLES.map((article) => (
                <li key={article.slug}>
                  <Link href={`/vaulthost/kb/${article.slug}/`} className="text-signal underline">
                    {article.title}
                  </Link>
                  <p className="text-text-secondary-v4">{article.excerpt}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
