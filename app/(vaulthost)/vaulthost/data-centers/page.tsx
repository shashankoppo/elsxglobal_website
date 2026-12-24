import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { ArrowRight, Building2, Globe, Headphones, Server, Shield } from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { DEPLOY_REGIONS } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { DATABASE_REGIONS } from '@/lib/managed-db/inventory';
import { STORAGE_REGIONS } from '@/lib/storage/objectKeys';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const OFFICES = listOffices();
const GA_REGIONS = DEPLOY_REGIONS.filter((region) => region.status === 'ga');
const ADVISORY_REGIONS = DEPLOY_REGIONS.filter((region) => region.status === 'advisory');
const ROADMAP_REGIONS = DEPLOY_REGIONS.filter((region) => region.status === 'roadmap');
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');

const STATUS_COPY: Record<(typeof DEPLOY_REGIONS)[number]['status'], string> = {
  ga: 'Self-serve checkout',
  advisory: 'Quote only — not a live hypervisor PoP',
  roadmap: 'Roadmap — quote only until nodes are live',
};

const CHOOSE_STEPS = [
  {
    label: '1. Pick a catalog plan',
    detail:
      `Hosting plans live in the plan registry and bill in INR plus GST. ${CATALOG_TAX_NOTE} Checkout does not add a data-center SKU, a metro ping product, or a published facility SLA.`,
  },
  {
    label: '2. Choose an India GA region',
    detail:
      'Self-serve hosting checkout offers Pune, Mumbai, and Delhi NCR. The chosen id is stored as the order’s server_location. The default when omitted is pune.',
  },
  {
    label: '3. Wait for fulfillment',
    detail:
      'Default fulfillment is staff-managed until an infrastructure node adapter is assigned. Staff deliver credentials. The location string is a fulfillment label, not a looking-glass result.',
  },
  {
    label: '4. Ask sales for other cities',
    detail:
      'Dubai is advisory. Singapore, Eindhoven, and Chicago are roadmap. Those ids are rejected at checkout and routed to a quote. They are not self-serve PoPs.',
  },
];

export default function DataCentersPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost locations"
        eyebrowIcon="globe"
        title={
          <>
            India GA checkout labels.{' '}
            <span className="text-signal">Offices are a different registry.</span>
          </>
        }
        description="VaultHost publishes which cities a customer can pick, which names are inventory labels, and which metros are advisory or roadmap. A counted global PoP fleet, a measured metro ping, a facility tier rating, and a carrier map are not published on this landing. Billing stays INR plus GST with local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open hosting checkout <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/locations/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Office registry
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {GA_REGIONS.length} GA
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">India self-serve checkout ids</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {EDGE_CLAIM ? renderClaimValue('edge_locations') : 'Unpublished'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {EDGE_CLAIM ? `${EDGE_CLAIM.label} · ${EDGE_CLAIM.status}` : 'Edge footprint'}
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {UPTIME_CLAIM ? renderClaimValue('uptime_sla') : 'Unpublished'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {UPTIME_CLAIM
                  ? `${UPTIME_CLAIM.label} · ${UPTIME_CLAIM.status}`
                  : 'Availability claim'}
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                Three location planes
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Office cities, hosting checkout ids, and cloud-desk inventory labels are stored in
                different registries. Mixing them produces a fake PoP map. This page keeps them apart.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Building2 className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Office and support cities</h3>
                <p className="text-text-secondary-v4">
                  The office registry lists Mumbai, Pune, Bengaluru, Gurugram, Dubai, and Singapore.
                  These are meeting and advisory corridors. Contact channels stay on the canonical
                  India support lines. Singapore is advisory coverage, not a live DC PoP.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Hosting checkout regions</h3>
                <p className="text-text-secondary-v4">
                  Self-serve checkout accepts only India GA ids: pune, mumbai, and delhi. Checkout
                  writes that id onto the order. Fulfillment copies it onto the hosting service.
                  Default fulfillment stays manual until a node adapter is live.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Globe className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Cloud inventory labels</h3>
                <p className="text-text-secondary-v4">
                  Object storage and managed-database desks store city names as inventory labels.
                  Those labels are not proof of a replica, a metro ping, or a live hypervisor in
                  that city. Frankfurt and Virginia names on a bucket are labels on this deployment.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What a customer can choose today
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Checkout ids come from the deploy-region catalog. Status is ga, advisory, or roadmap.
              Self-serve purchase is limited to GA.
            </p>
          </ScrollReveal>

          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">India GA — self-serve checkout</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {GA_REGIONS.map((region) => (
              <PanelCard key={region.id} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4">{region.label}</h4>
                <p className="text-xs uppercase tracking-wider text-signal mt-1">{STATUS_COPY[region.status]}</p>
                <p className="text-sm text-text-secondary-v4 mt-2">{region.description}</p>
                <p className="text-xs text-text-muted-v4 mt-3 font-mono">id {region.id} · {region.timezone}</p>
              </PanelCard>
            ))}
          </div>

          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">Advisory and roadmap — quote only</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...ADVISORY_REGIONS, ...ROADMAP_REGIONS].map((region) => (
              <PanelCard key={region.id} className="v4-panel p-5">
                <h4 className="text-base font-medium text-text-primary-v4">{region.label}</h4>
                <p className="text-xs uppercase tracking-wider text-text-muted-v4 mt-1">
                  {STATUS_COPY[region.status]}
                </p>
                <p className="text-sm text-text-secondary-v4 mt-2">{region.description}</p>
                <Link
                  href={`/contact/?intent=quote&product=region-${region.id}`}
                  className="text-sm text-signal inline-flex items-center gap-1 mt-3"
                >
                  Request a quote <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Inventory labels on cloud desks
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              These names appear when you create a bucket or a database request. They are catalog
              ids on the signed-in account. They do not expand the hosting checkout GA set.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Object storage</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {STORAGE_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 mt-4">
                Bytes sit on this deployment’s file store unless an object-store adapter is
                configured. An unspecified or legacy auto label is stored as unspecified region.
              </p>
              <Link href="/vaulthost/storage/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Storage landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Managed databases</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {DATABASE_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 mt-4">
                An unknown region value is stored as the Mumbai inventory label. Connection fields
                appear only after a host is recorded. Hyderabad here is an inventory label, not a
                GA hosting checkout city.
              </p>
              <Link
                href="/vaulthost/managed-databases/"
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Managed databases landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Office registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Offices are for meetings and delivery coverage. They share the canonical support
              phones and email. A published street address or a local UAE or Singapore DID is not
              listed.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {OFFICES.map((office) => (
              <PanelCard key={office.id} className="v4-panel p-5">
                <h3 className="text-base font-medium text-text-primary-v4">
                  {office.city}, {office.country}
                </h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{office.focus}</p>
                <p className="text-xs text-text-muted-v4 mt-2">{office.visitPolicy}</p>
              </PanelCard>
            ))}
          </div>
          <p className="text-sm text-text-muted-v4 mt-8 text-center">
            Support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
          </p>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              How location is chosen
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              There is no looking glass on this landing. Metro ping, packet traces, and facility
              photos are shown only when a measured inventory exists.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {CHOOSE_STEPS.map((item) => (
              <div key={item.label}>
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{item.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Status is this deployment</h3>
              <p className="text-text-secondary-v4">
                /vaulthost/status runs live probes for application health, authentication, and the
                database control plane. Those millisecond readings are in-process checks on this
                website. They are not a customer-path ping from Pune, Mumbai, or Delhi NCR.
                {UPTIME_CLAIM
                  ? ` ${UPTIME_CLAIM.label} is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}.`
                  : ' A platform availability figure is unpublished until it is in the claims registry.'}{' '}
                ISO 27001-aligned is the compliance phrase used here. A facility certification or
                SOC report is not claimed.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Headphones className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
              <p className="text-text-secondary-v4">
                VaultHost is operated for India-first billing and data sovereignty. Ask about a
                city, a node, or a quote from Portal Support, {CONTACT.email.support}, or{' '}
                {CONTACT.phone.primary}. PCI-DSS compliant payment processing is via Razorpay.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Compare hosting plans on the pricing page. Prices come from the plan registry. {CATALOG_TAX_CARD_NOTE}.</li>
                  <li>At checkout, choose Pune, Mumbai, or Delhi NCR. Billing country is separate from deploy region.</li>
                  <li>After payment, keep the service id. Staff or the adapter deliver credentials.</li>
                  <li>Read /vaulthost/status for this website’s control plane, not a per-city facility dashboard.</li>
                  <li>For Dubai, Singapore, EU, or US placement, request a quote. Checkout rejects those ids.</li>
                  <li>For offices and visit policy, use the locations registry. Meetings are by appointment.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/checkout/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Checkout <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/locations/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Offices <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/status/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Platform status <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No published metro ping, looking glass, or customer-path latency SLA.</li>
                  <li>No counted global PoP fleet, anycast map, or live edge location list.</li>
                  <li>No facility tier rating, power design, cooling spec, port-speed figure, or named transit provider.</li>
                  <li>No multi-AZ or multi-region failover product sold from this page.</li>
                  <li>No self-serve checkout for Dubai, Singapore, Eindhoven, or Chicago.</li>
                  <li>Cloud desk city names stay inventory labels until an adapter records a real host in that city.</li>
                  <li>{EDGE_CLAIM ? EDGE_CLAIM.description : 'A global PoP count is unpublished until a counted inventory exists.'}</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
