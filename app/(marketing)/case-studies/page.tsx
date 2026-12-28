'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { listSolutionBriefs } from '@/lib/content/solution-briefs';
import { getClaim } from '@/lib/claims';

export default function CaseStudiesPage() {
  const briefs = listSolutionBriefs();
  const clients = getClaim('clients')?.value ?? '~150+';
  const countries = getClaim('countries')?.value ?? '40+';

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="Solution briefs"
        description={`Industry patterns we design for—not invented logos or anonymous “unicorn” fiction. Verified footprint: ${clients} clients · ${countries} countries (claims registry).`}
        eyebrow="Proof without theater"
      />

      <ScrollReveal>
        <section className="v4-section pt-4 pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <p className="text-sm text-text-secondary-v4 max-w-3xl">
              We retired placeholder case studies with fictitious authors and unverified metrics. These briefs describe
              real product boundaries (VaultHost, reseller ledger, Action Gateway, VaultAnalytics) you can verify in the
              control plane and KB.{' '}
              <Link href="/start/" className="text-signal font-semibold">Send a project brief</Link> if you want a scoped conversation after reading these references.
            </p>

            <div className="grid gap-6 lg:grid-cols-2">
              {briefs.map((brief) => (
                <article
                  key={brief.slug}
                  className="rounded-2xl border border-hairline bg-ink-surface p-6 md:p-8 space-y-4"
                >
                  <p className="text-[11px] uppercase tracking-wider text-signal font-semibold">{brief.industry}</p>
                  <h2 className="text-xl md:text-2xl font-semibold text-text-primary-v4">{brief.title}</h2>
                  <p className="text-sm text-text-secondary-v4">{brief.summary}</p>

                  <div>
                    <h3 className="text-xs uppercase tracking-wider text-text-muted-v4 mb-2">Challenges</h3>
                    <ul className="text-sm text-text-secondary-v4 space-y-1 list-disc pl-4">
                      {brief.challenges.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs uppercase tracking-wider text-text-muted-v4 mb-2">Approach</h3>
                    <ul className="text-sm text-text-secondary-v4 space-y-1 list-disc pl-4">
                      {brief.approach.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs uppercase tracking-wider text-text-muted-v4 mb-2">Honest outcomes</h3>
                    <ul className="text-sm text-text-secondary-v4 space-y-1 list-disc pl-4">
                      {brief.outcomesHonest.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    {brief.hrefs.map((h) => (
                      <Link
                        key={h.href}
                        href={h.href}
                        className="inline-flex items-center gap-1 text-sm text-signal font-semibold"
                      >
                        {h.label} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>
    </main>
  );
}
