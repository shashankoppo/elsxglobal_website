import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Globe,
  KeyRound,
  ListChecks,
  Lock,
  Server,
  Shield,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const REQUEST_STATUSES = [
  {
    label: 'No row yet',
    detail:
      'An empty certificate history means nothing has been requested for that service. Sample certificates and expiry dates are not invented on this page.',
  },
  {
    label: 'Issued',
    detail:
      'The hosting panel accepted the domain on that service and the request row is stored as issued. HTTPS still depends on DNS pointing at the service and on the panel serving the certificate.',
  },
  {
    label: 'Failed',
    detail:
      'The panel rejected the request or was not configured. The row stores a public error. The previous certificate state on the server is unchanged until a later request succeeds.',
  },
  {
    label: 'Staff follow-up',
    detail:
      'Default fulfillment stays manual until a hosting panel is configured for the node. Staff issue or install the certificate, then record the outcome. A ticket does not invent a live certificate.',
  },
];

const PLANES = [
  {
    title: 'This website',
    detail:
      'TLS for elsxglobal.com is terminated at the reverse proxy in front of this deployment. That operator certificate is separate from a certificate on a customer hostname.',
  },
  {
    title: 'Paid hosting service',
    detail:
      'A customer certificate is tied to a hosting service that already has a domain or hostname. Shared hosting uses the configured panel adapter when that panel is live for the node.',
  },
  {
    title: 'DNS desk',
    detail:
      'VaultDNS stores zones and records for the signed-in account. Saving a TXT or A record does not issue a certificate and does not run a DNS-01 challenge.',
  },
];

export default function SslPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost certificates"
        eyebrowIcon="shield"
        title={
          <>
            Certificates on a paid service.{' '}
            <span className="text-signal">Issued when the panel accepts the domain.</span>
          </>
        }
        description="Buy ssl-dv-starter or request a domain certificate against a hosting service that already has a hostname. Issuance goes through the configured hosting panel. The request is stored as issued or failed. There is no edge certificate manager and no DNS-01 challenge on an anycast network."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=ssl-dv-starter&billing=annual"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Buy ssl-dv-starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/service/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Request on a paid service
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Service</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Needs a domain on the row</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Panel</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Configured hosting adapter</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Issued</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Or failed, stored on the account</div>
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
                What ships for certificates today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                VaultHost can ask a configured hosting panel to issue a domain certificate for a
                service you already own. Checkout, DNS inventory, and TLS are three different
                planes. Operator HTTPS on this website is a fourth plane.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Tied to a paid service</h3>
                <p className="text-text-secondary-v4">
                  A request needs a hosting service on the signed-in account and a domain or
                  hostname on that row. Checkout for shared, VPS, or other catalog plans is INR plus GST
                  from the plan registry. {CATALOG_TAX_NOTE} Buying a plan does not mint a certificate by
                  itself. PCI-DSS compliant payment processing is via Razorpay.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Panel issuance</h3>
                <p className="text-text-secondary-v4">
                  When the hosting panel is configured, the signed-in action asks that panel to
                  issue a certificate for the service domain. The adapter uses the panel user on
                  the service, or the configured panel account. If the panel URL, user, or secret
                  is missing, the request fails and no certificate is invented.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <ListChecks className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Issued or failed</h3>
                <p className="text-text-secondary-v4">
                  Each attempt writes a request row with the domain and a status of issued or
                  failed. Failed rows keep a public error string. The portal service list does
                  not currently show those rows. An empty history still means nothing was issued
                  for that service.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Globe className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">DNS must already point</h3>
                <p className="text-text-secondary-v4">
                  The domain has to resolve to the service before the panel can complete domain
                  validation. VaultDNS can store the records after a DNS plan is on the account.
                  Public answers still wait on registrar nameserver delegation. This landing does
                  not run a live DNS lookup.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff when the panel is absent</h3>
                <p className="text-text-secondary-v4">
                  Default order fulfillment is staff-managed until a live node adapter is
                  assigned. VPS and dedicated rows often stay on that path. Staff can install a
                  certificate on the server and confirm HTTPS. Open a support ticket with the
                  service id.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Account isolation</h3>
                <p className="text-text-secondary-v4">
                  The issuance action reads the signed-in session and the service owned by that
                  user. Another tenant cannot request a certificate on your service id. Request
                  rows are readable by the owning account.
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
              How a certificate is requested
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              There is no public certificate shop on this page. Use a paid service, point DNS,
              then request issuance or ask staff.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Sign in on elsxglobal.com and open the paid service that should serve HTTPS.</li>
                <li>Confirm the service row has a domain or hostname. A request without a domain is rejected.</li>
                <li>Point that name at the service. If you host DNS here, create the zone, save records, then delegate nameservers at the registrar.</li>
                <li>Wait until the service is active and credentials have been delivered. Pending provisioning is not a live web root.</li>
                <li>
                  Ask for issuance on that service. The current service console lists access and
                  power, and it does not show a certificate button. Open Portal Support with the
                  service id if you need staff to run the panel request.
                </li>
                <li>Confirm HTTPS in a browser after the request is issued. A stored issued row is the record that the panel accepted the domain.</li>
              </ol>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">What the platform actually does</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>The action loads the service for the signed-in user, then reads the domain or hostname.</li>
                <li>It calls the configured hosting panel to issue a domain certificate for that name.</li>
                <li>Success stores status issued. Failure stores status failed and returns a public error.</li>
                <li>Renewal is whatever the hosting panel already does for certificates it issued. This repository has no certificate-renewal cron and no 60-day or 90-day automation claim.</li>
                <li>Wildcard names, extra SAN names, and organization-validated certificates are staff requests. They are not catalog SKUs.</li>
                <li>Custom certificate upload, hardware key stores, and a TLS policy editor are not on this product.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Statuses you will see
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Request rows use issued or failed. Hosting services use their own provisioning
              labels. Neither set is a published uptime SLA or a lab grade.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {REQUEST_STATUSES.map((status) => (
              <PanelCard key={status.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{status.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{status.detail}</p>
              </PanelCard>
            ))}
          </div>
          <h3 className="text-lg font-medium text-text-primary-v4 mb-4">Three TLS planes</h3>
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
                  <li>Attach the domain and finish DNS, including registrar delegation if VaultDNS holds the zone.</li>
                  <li>Open a support ticket for issuance, wildcard coverage, or an organization-validated certificate.</li>
                  <li>Read the knowledge-base note on requesting a certificate on a paid service.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultDNS landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ssl/wildcard/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Wildcard notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ssl/comodo/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Organization-validated notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/kb/custom-domain-ssl-setup/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Certificate request guide <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this product</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>ssl-dv-starter is the paid DV request SKU. Issuance still uses the hosting panel or staff.</li>
                  <li>No automatic wildcard issuance, multi-level wildcard shop, or free re-issue counter.</li>
                  <li>No DNS-01 challenge on an anycast or BGP network. VaultDNS does not complete certificate validation.</li>
                  <li>No edge TLS terminator, regional handshake PoP list, 0-RTT product, or published handshake timing.</li>
                  <li>No post-quantum TLS policy editor, cipher studio, HSTS preload switch, or OCSP stapling console.</li>
                  <li>No custom certificate upload, EV browser-bar guarantee, CA warranty table, or hardware security module claim.</li>
                  <li>No self-serve renewal dashboard. Ask staff before a panel-issued certificate expires if HTTPS fails.</li>
                  <li>Hosting-plan feature lists that mention SSL still depend on a domain, a live service, and panel or staff issuance.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
