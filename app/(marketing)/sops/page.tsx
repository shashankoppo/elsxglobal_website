import Link from 'next/link'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { SOP_REGISTRY } from '@/lib/modules/sops/registry'

export const metadata = catalogMetadata('/sops')

export default function PublicSopsPage() {
  return (
    <>
      <CatalogPage path="/sops" />
      <section className="bg-ink text-text-primary-v4 pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.18em] text-signal">Published procedures</p>
            <h2 className="text-2xl font-semibold">Pick the path that matches the work</h2>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {SOP_REGISTRY.filter((sop) => sop.audience !== 'staff').map((sop) => (
              <li key={sop.slug} className="rounded-2xl border border-hairline bg-ink-surface/40 p-6 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{sop.audience}</p>
                <h3 className="text-lg font-semibold">{sop.title}</h3>
                <p className="text-sm leading-relaxed text-text-secondary-v4">{sop.summary}</p>
                {sop.kbSlug && (
                  <Link href={`/vaulthost/kb/${sop.kbSlug}/`} className="inline-flex text-sm text-signal">
                    Open the guide
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
