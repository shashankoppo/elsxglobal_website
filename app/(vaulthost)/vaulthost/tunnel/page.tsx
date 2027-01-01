'use client';

import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { ArrowRight, Lock, Key, Server, Shield } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { DEFAULT_TUNNEL_BASE_DOMAIN, FRP_RELEASES_URL, TUNNEL_PORTAL_PATH } from '@/lib/tunnel/inventory';

export default function VaultTunnelPage() {
  return (
    <div className="min-h-screen bg-black text-white selection:bg-signal/30">
      <PageHeroV4
        eyebrow="VaultTunnel"
        title={<>Tunnel inventory for this account. <span className="text-signal">Connector required.</span></>}
        description="Create a named tunnel, run the connector on your origin, and publish a public URL from the portal. Traffic moves only after that connector checks in. This is VaultTunnel on this deployment, not a third-party tunnel network."
      />

      <section className="py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 border-y border-white/10 py-12 mb-24">
              <div className="text-center">
                <div className="text-3xl font-light text-white mb-2 v4-display">Inventory</div>
                <div className="text-sm text-gray-400">Names and hashed tokens</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-light text-white mb-2 v4-display">Once</div>
                <div className="text-sm text-gray-400">Token shown at create</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-light text-white mb-2 v4-display">FRP</div>
                <div className="text-sm text-gray-400">Only if ingress is configured</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-light text-white mb-2 v4-display">Portal</div>
                <div className="text-sm text-gray-400">Account-scoped desk</div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <div className="mb-24">
              <h2 className="text-3xl font-light mb-12 text-center v4-display">What you record on the desk</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  { title: 'HTTP or HTTPS target', desc: 'Store a local host and port for a web app or API on your machine.' },
                  { title: 'TCP or UDP target', desc: 'Record a TCP or UDP origin when the tunnel plan and ingress allow it.' },
                  { title: 'Hostname', desc: `A default name sits under ${DEFAULT_TUNNEL_BASE_DOMAIN}. Public traffic still needs a registered connector.` },
                  { title: 'Hashed token', desc: 'The desk stores a hash. The raw token is shown once so you can configure your connector.' },
                ].map((tunnel) => (
                  <div key={tunnel.title} className="p-6 rounded-xl border border-white/10 bg-white/5">
                    <h3 className="font-medium mb-2 text-white">{tunnel.title}</h3>
                    <p className="text-sm text-gray-400">{tunnel.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.2}>
            <div className="mb-24">
              <h2 className="text-3xl font-light mb-12 text-center v4-display">How a tunnel actually goes live</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <PanelCard
                  title="Buy a tunnel plan"
                  description="Checkout uses INR and GST from the plan registry. Inventory creates stay closed until that plan is on the account."
                  icon={<Lock className="w-6 h-6 text-signal" />}
                />
                <PanelCard
                  title="Create the tunnel"
                  description="Name the tunnel, pick a protocol, and save the local target. The portal lists it as inventory until a connector is seen."
                  icon={<Server className="w-6 h-6 text-signal" />}
                />
                <PanelCard
                  title="Run the connector, then open the URL"
                  description="Copy the install command from the portal, run it beside the local service, and wait until the tunnel is Healthy. The public URL then reaches that service."
                  icon={<Key className="w-6 h-6 text-signal" />}
                />
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.25}>
            <div className="mb-24 grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
              <div>
                <h2 className="text-3xl font-light mb-6 v4-display">Connector notes</h2>
                <p className="text-gray-400 mb-6">
                  The portal shows the install command for Linux, Linux user, macOS, Windows, FreeBSD, Docker, and Kubernetes. The connector is the VaultHost process served from this site. Optional FRP ingress can still publish a hostname when ops has configured it.
                </p>
                <ul className="list-disc list-inside text-gray-400 space-y-2 text-sm">
                  <li>Create the tunnel in the portal, then run the connector command on the origin machine.</li>
                  <li>Keep the one-time token off tickets and chat. The desk stores only the hash after create.</li>
                  <li>Add path routes, a replica connector, or Zero Trust access after the tunnel is Healthy.</li>
                </ul>
                <p className="mt-6 text-sm text-gray-500">Support: {CONTACT.email.support}</p>
                <div className="mt-6 flex flex-wrap gap-4">
                  <Link href={`${TUNNEL_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                    Open the tunnel desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a href={FRP_RELEASES_URL} className="inline-flex items-center gap-2 text-sm text-gray-300" rel="noreferrer" target="_blank">
                    FRP releases
                  </a>
                </div>
              </div>
              <PanelCard className="p-6 border border-white/10 bg-white/5">
                <Shield className="w-6 h-6 text-signal mb-4" />
                <h3 className="text-lg font-medium text-white mb-3">Limits</h3>
                <ul className="space-y-3 text-sm text-gray-400">
                  <li>Not a global PoP fleet and not a live WireGuard map.</li>
                  <li>Access policies, SSO gates, and Kubernetes ingress are not claimed on this landing.</li>
                  <li>Audit trails for who used a tunnel are not published here.</li>
                  <li>Creating a record does not open a public port on VaultHost by itself.</li>
                </ul>
              </PanelCard>
            </div>
          </ScrollReveal>

          <ProductPricingSection
            productId="tunnel"
            hideComparison
            subtitle="INR from the plan registry. These SKUs sell tunnel inventory on the account, plus connector setup when ingress is configured."
          />
        </div>
      </section>
    </div>
  );
}
