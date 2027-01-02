import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Headphones,
  ListChecks,
  Lock,
  Server,
  Shield,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const REPORT_ITEMS = [
  {
    label: 'Service id',
    detail:
      'Staff work from a paid service on the signed-in account. Include the id from Portal → Services. A hostname alone is not enough when several services share a name pattern.',
  },
  {
    label: 'When it started',
    detail:
      'Give the time the site, panel, or API became slow or unreachable, and the timezone. Staff cannot reconstruct an unpublished attack graph from a one-line “we are under attack” note.',
  },
  {
    label: 'What you observed',
    detail:
      'Timeouts, 5xx responses, login failures, panel lockouts, or a sudden traffic spike on the server you can see. Attach logs from your application if you have them.',
  },
  {
    label: 'What staff can do',
    detail:
      'Staff inspect the service, the node, and this website’s control plane. A ticket opens an incident record. It does not mint a scrubbing centre, a BGP advertisement, or a published capacity figure.',
  },
];

const PLANES = [
  {
    title: 'This website',
    detail:
      'elsxglobal.com sits behind the reverse proxy that terminates TLS for this deployment. The API gateway rate-limits auth, REST, and storage requests and returns 429 when a client exceeds the zone. That protects the control plane. It is not customer-site DDoS mitigation.',
  },
  {
    title: 'Paid hosting service',
    detail:
      'A customer hostname lives on a hosting service after payment and staff or adapter fulfillment. Reachability depends on that node, DNS, and the application. Default fulfillment stays staff-managed until a live adapter is assigned.',
  },
  {
    title: 'Inventory desks',
    detail:
      'VaultWAF and VaultCDN store policy for the signed-in account. The edge adapters are still later, so those desks do not enforce rules, count hits, or publish a PoP map. Saving a rule is inventory.',
  },
];

export default function VaultDDoSPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost availability"
        eyebrowIcon="shield"
        title={
          <>
            Incident posture for this platform.{' '}
            <span className="text-signal">Capacity is not published.</span>
          </>
        }
        description="VaultHost sells ddos-protect-starter as a paid incident SKU and does not publish a scrubbing network, a mitigation time, or an attack-size ceiling. This website’s API gateway rate-limits control-plane requests. Customer services are paid hosting rows with staff incident response. Report an outage from Portal Support with the service id."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=ddos-protect-starter&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Buy ddos-protect-starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/support/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open a support ticket
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Paid SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">ddos-protect-starter incident plan</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Gateway</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Rate limits on this deployment</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Ticket</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Portal Support with service id</div>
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
                What ships for abuse and availability today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Protection on this platform is split across the operator site, paid customer
                services, and inventory desks. Those planes do different jobs. None of them is a
                published volumetric scrubbing product.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Operator control plane</h3>
                <p className="text-text-secondary-v4">
                  Public traffic to this website is terminated at the reverse proxy. The API
                  gateway in front of auth, REST, and storage applies request rate limits and
                  answers HTTP 429 when a client exceeds the configured zone. JWT sessions, row-level
                  security, and staff RBAC sit behind that gateway. This is abuse control for
                  elsxglobal.com.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Paid hosting service</h3>
                <p className="text-text-secondary-v4">
                  Customer sites run on a hosting service after checkout in INR plus GST from the
                  plan registry. {CATALOG_TAX_NOTE} PCI-DSS compliant payment processing is via
                  Razorpay. Fulfillment is staff-managed until a live node adapter is assigned.
                  Availability of a customer hostname is a hosting and DNS question. Buying a plan
                  does not attach a published mitigation capacity.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">WAF policy inventory</h3>
                <p className="text-text-secondary-v4">
                  A WAF plan on the account stores detect or block intent, OWASP Core ruleset
                  metadata, and an optional domain. The edge WAF adapter is still later. The desk
                  reports that live blocking, rule hits, and blocked-attack counts are unpublished.
                  Gateway rate limits are a different control from a WAF fleet.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <ListChecks className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Stored rules, not live firewall</h3>
                <p className="text-text-secondary-v4">
                  Signed-in accounts can persist security-rule rows. A hosting service can store a
                  firewall JSON field. Live hypervisor firewall control is off on the service
                  console until a real adapter is on that service. An under-attack flag, if saved,
                  is a stored rule. It does not reroute traffic.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Ticket className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff incident response</h3>
                <p className="text-text-secondary-v4">
                  When a service is slow or unreachable, open Portal Support. Staff already deliver
                  credentials, work tickets, and operate the nodes. There is no customer NOC
                  console, no live threat map on this landing, and no automatic reroute into a
                  published scrubbing centre.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  VaultHost is operated for India-first billing and data sovereignty. Support is
                  reached from the portal, {CONTACT.email.support}, or {CONTACT.phone.primary}.
                  Status probes on /vaulthost/status describe this website’s control plane. They
                  are not a per-customer attack dashboard.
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
              How a customer reports an incident
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              There is no self-serve mitigation button on this landing. Use a paid service, then
              open a ticket or call support. Staff follow up from the account.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Sign in on elsxglobal.com and open the paid service that is slow or unreachable.</li>
                <li>Copy the service id. Confirm DNS still points at that service if the hostname recently changed.</li>
                <li>Open Portal → Support and create a ticket. Mark priority high or critical when the site is down.</li>
                <li>Include the service id, hostname, start time, and what you observed. Application logs help.</li>
                <li>If you cannot sign in, email {CONTACT.email.support} or call {CONTACT.phone.primary} with the same facts.</li>
                <li>Read /vaulthost/status for this website. A green operator probe does not prove a customer node is healthy.</li>
              </ol>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">What the platform actually does</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>The ticket is stored on the signed-in account with status, priority, and staff replies.</li>
                <li>Staff inspect the service row, credentials, and the node. Default fulfillment remains manual until an adapter is live.</li>
                <li>Operator abuse on this website is handled with gateway rate limits, auth, and staff review of the control plane.</li>
                <li>WAF and CDN desks keep policy inventory. They do not start live blocking when a ticket is opened.</li>
                <li>CDN policy inventory does not place a customer hostname behind a published anycast cache.</li>
                <li>Checkout sells ddos-protect-starter as an incident SKU. There is no published scrubbing capacity or false-positive rate.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What to put in the ticket
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Support clocks start when the ticket is stored. First response and resolve times
              are operational. They are not a published mitigation SLA for attack traffic.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {REPORT_ITEMS.map((item) => (
              <PanelCard key={item.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{item.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">Three availability planes</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANES.map((plane) => (
              <PanelCard key={plane.title} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{plane.title}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{plane.detail}</p>
              </PanelCard>
            ))}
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
                <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Buy a hosting plan from the plan registry if the account has no service yet. {CATALOG_TAX_CARD_NOTE}.</li>
                  <li>Wait for staff or the adapter to deliver the service. Keep the service id.</li>
                  <li>Point DNS at the service. VaultDNS records still need registrar delegation.</li>
                  <li>If you bought WAF Starter, store detect or block policy and read the adapter status on the desk.</li>
                  <li>Open a support ticket when a service is down. Include the service id.</li>
                  <li>Read the knowledge-base note on reporting a traffic or availability incident.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultWAF landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/security/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Security overview <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/status/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Platform status <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/kb/mitigating-layer7-ddos/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Incident report guide <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this product</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>ddos-protect-starter is the paid incident SKU. This landing does not publish a scrubbing capacity or mitigation time.</li>
                  <li>No published always-on L3, L4, or L7 scrubbing, and no unmetered attack-size figure.</li>
                  <li>No mitigation-time claim, false-positive rate, or live threat-map of attack origins.</li>
                  <li>No FlowSpec BGP, BGP anycast scrubbing, or published scrubbing centres.</li>
                  <li>No live WAF or CDN adapter. Policy desks store inventory until those adapters leave later.</li>
                  <li>No customer CAPTCHA or JavaScript challenge product attached to this landing.</li>
                  <li>No self-serve under-attack switch that reroutes a customer hostname.</li>
                  <li>Hosting-plan feature lists that mention DDoS still depend on the node, DNS, and staff. They are not a measured capacity.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
