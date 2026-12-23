import Link from 'next/link'
import { CatalogPage, catalogMetadata } from '@/components/seo/CatalogPage'
import { SOP_REGISTRY } from '@/lib/modules/sops/registry'

export const metadata = catalogMetadata('/sops')

export default function PublicSopsPage() {
  return (
    <>
      <CatalogPage path="/sops" />
      <section className="bg-ink text-text-primary-v4 pb-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h2 className="text-xl font-semibold">Published procedures</h2>
          <ul className="space-y-3">
            {SOP_REGISTRY.filter((sop) => sop.audience !== 'staff').map((sop) => (
              <li key={sop.slug} className="rounded-xl border border-hairline p-4">
                <p className="font-medium">{sop.title}</p>
                <p className="text-xs uppercase tracking-wide text-text-muted-v4 mt-1">
                  {sop.category} · {sop.audience} · {sop.status}
                </p>
                <p className="text-sm text-text-secondary-v4 mt-2">{sop.summary}</p>
                {sop.kbSlug && (
                  <Link href={`/vaulthost/kb/${sop.kbSlug}/`} className="text-sm text-signal underline mt-2 inline-block">
                    Knowledge base guide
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
