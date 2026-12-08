import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { CONTACT } from '@/lib/contact';
import { buildMetadata } from '@/lib/metadata';
import { PARTNER_PROGRAMS } from '@/lib/partners/programs';
import { PartnerApplyForm } from '@/components/partners/apply-form';

export const metadata: Metadata = buildMetadata({
  title: 'Partner programs',
  description:
    'Reseller, infrastructure collaboration, and delivery partner programs for VaultHost and ELSxGlobal. Jurisdiction tax identity required. Orchestration plane fulfills every order.',
  path: '/partners',
  keywords: ['VaultHost partner', 'reseller program', 'infrastructure collaboration', 'ELSxGlobal outsourcing partner'],
});

export default function PartnersPage() {
  return (
    <>
      <PageHeroV4
        eyebrow="Ecosystem"
        title={
          <>
            Partner on <span className="text-signal">our terms</span>
          </>
        }
        description="Resell VaultHost, place real infrastructure into the catalog, or take scoped delivery work. One orchestration plane. Tax identity for your jurisdiction. No invented rankings."
      />
      <section className="v4-section">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid gap-6 lg:grid-cols-3">
            {PARTNER_PROGRAMS.map((program) => (
              <article key={program.id} id={program.id} className="v4-panel p-6 space-y-4">
                <h2 className="text-lg font-semibold text-text-primary-v4">{program.name}</h2>
                <p className="text-sm text-text-secondary-v4">{program.summary}</p>
                <p className="text-xs text-text-muted-v4">{program.audience}</p>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted-v4 mb-2">You bring</h3>
                  <ul className="space-y-1 text-sm text-text-secondary-v4">
                    {program.youBring.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted-v4 mb-2">We provide</h3>
                  <ul className="space-y-1 text-sm text-text-secondary-v4">
                    {program.weProvide.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-xs text-text-secondary-v4"><strong className="text-text-primary-v4">Commercial. </strong>{program.commercial}</p>
                <p className="text-xs text-text-secondary-v4"><strong className="text-text-primary-v4">SLA. </strong>{program.sla}</p>
                <p className="text-xs text-text-secondary-v4"><strong className="text-text-primary-v4">Orchestration. </strong>{program.orchestration}</p>
              </article>
            ))}
          </div>

          <div className="v4-panel p-6 space-y-3 text-sm text-text-secondary-v4">
            <h2 className="text-lg font-semibold text-text-primary-v4">How the control plane works</h2>
            <p>
              Paid orders enter one fulfillment path. The orchestration layer claims the order once, then provisions through the active mode (manual credential delivery or an attached node). Infrastructure partners are nodes in that plane. Delivery partners execute statements of work owned by the same plane. Assistants may draft steps. A named human remains accountable.
            </p>
            <p>
              This platform connects to the ELSxGlobal site and VaultHost catalog already in this repository. External ELSx properties stay linked from the footer. Partner traffic does not get a private bypass API.
            </p>
            <p>
              Questions: <a className="text-signal" href={`mailto:${CONTACT.email.sales}`}>{CONTACT.email.sales}</a>
              {' · '}
              <Link className="text-signal" href="/terms">Partner terms</Link>
              {' · '}
              <Link className="text-signal" href="/docs/partner">Integration spec</Link>
            </p>
          </div>

          <div className="v4-panel p-6">
            <h2 className="text-lg font-semibold text-text-primary-v4 mb-4">Apply</h2>
            <PartnerApplyForm />
          </div>
        </div>
      </section>
    </>
  );
}
