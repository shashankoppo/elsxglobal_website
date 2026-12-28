import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { PageHeroV4 } from '@/components/ui/page-hero-v4'
import { PanelCard } from '@/components/ui/panel-card'
import { ScrollReveal } from '@/components/ui/scroll-reveal'
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'

const ROWS = [
  {
    topic: 'Hosting fulfillment',
    typical: 'Self-serve hyperscaler consoles assume you already operate the cloud account.',
    ours: 'VaultHost sells plan-registry SKUs in INR. Default fulfillment is staff-managed until a node adapter is assigned. Credentials appear after they are recorded.',
  },
  {
    topic: 'Email',
    typical: 'Suite mailbox products often sell per seat and hide the host, DNS, and adapter steps.',
    ours: 'email-starter and email-business are plan prices, not a per-mailbox tariff. Mailboxes wait for credentials, a domain, and the configured panel adapter.',
  },
  {
    topic: 'DNS and domains',
    typical: 'Registrar marketing often bundles anycast DNS, instant lock, and a global fleet.',
    ours: 'Domain checkout is a 1–10 year catalog SKU. VaultDNS is a separate desk. Public resolution waits on registrar nameserver delegation. This is not an ICANN registrar console.',
  },
  {
    topic: 'Cloud desks',
    typical: 'Edge and CDN pages often publish a counted PoP fleet and live hit rates.',
    ours: 'CDN, WAF, workers, pages, KV, and queues store signed-in inventory until an adapter reports runtime.',
  },
  {
    topic: 'Software delivery',
    typical: 'Template agencies often sell a theme and a launch date before the scope exists.',
    ours: 'ELSxTech scopes websites, applications, and SaaS per engagement. A lead is a conversation. References are solution briefs, not invented logos.',
  },
  {
    topic: 'Price presentation',
    typical: 'Public pages often publish a competitor undercut table.',
    ours: `List prices come from the plan registry in paise. ${CATALOG_TAX_CARD_NOTE}. This page does not publish a competitor price table.`,
  },
]

export default function WhyVaultHostPage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="Operating model"
        eyebrowIcon="shield"
        title={
          <>
            Clear operating model.{' '}
            <span className="text-signal">No invented fleet, SLA, or undercut table.</span>
          </>
        }
        description="This page compares how VaultHost and ELSxGlobal actually ship against typical alternative categories. It is a buying aid, not a smear sheet and not a contract."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/start/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm">
            Send a project brief <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/vaulthost/plans/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm">
            Open every SKU page
          </Link>
        </div>
      </PageHeroV4>

      <section className="v4-section">
        <div className="max-w-6xl mx-auto px-4 space-y-4">
          {ROWS.map((row, index) => (
            <ScrollReveal key={row.topic} delay={index * 40}>
              <PanelCard className="p-6 grid gap-4 md:grid-cols-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-signal">Topic</p>
                  <h2 className="mt-2 text-lg font-semibold">{row.topic}</h2>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-text-muted-v4">Typical alternative</p>
                  <p className="mt-2 text-sm text-text-secondary-v4">{row.typical}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-signal">What we ship</p>
                  <p className="mt-2 text-sm text-text-secondary-v4">{row.ours}</p>
                </div>
              </PanelCard>
            </ScrollReveal>
          ))}
        </div>
      </section>
    </main>
  )
}
