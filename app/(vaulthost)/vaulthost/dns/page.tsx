'use client';

import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { ArrowRight, Globe, Shield, Code } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';

export default function VaultDNSPage() {
  return (
    <div className="min-h-screen bg-black text-white selection:bg-signal/30">
      <PageHeroV4
        eyebrow="VaultDNS"
        title={<>Authoritative zones on this account. <span className="text-signal">Delegation still required.</span></>}
        description="Create zones and records from the portal. Changes are stored for this account and sent to the configured DNS backend. Public resolution depends on registrar nameserver delegation. This is not a global anycast DNS network."
      />

      <section className="py-12 sm:py-16 lg:py-24 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 border-y border-white/10 py-8 sm:py-12 mb-16 sm:mb-24">
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-light text-white mb-2 v4-display">Zones</div>
                <div className="text-xs sm:text-sm text-gray-400">Account inventory</div>
              </div>
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-light text-white mb-2 v4-display">Records</div>
                <div className="text-xs sm:text-sm text-gray-400">A, AAAA, CNAME, MX, TXT</div>
              </div>
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-light text-white mb-2 v4-display">Backend</div>
                <div className="text-xs sm:text-sm text-gray-400">Reported on the desk</div>
              </div>
              <div className="text-center">
                <div className="text-2xl sm:text-3xl font-light text-white mb-2 v4-display">Registrar</div>
                <div className="text-xs sm:text-sm text-gray-400">You delegate nameservers</div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <div className="mb-16 sm:mb-24">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-light mb-8 text-center v4-display">Record types you can store</h2>
              <div className="overflow-x-auto pb-2">
                <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                  {['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'].map((record) => (
                    <span key={record} className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-white/10 bg-white/5 text-xs sm:text-sm font-mono hover:border-signal/50 transition-colors">
                      {record}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-center text-sm text-gray-400 mt-6 max-w-2xl mx-auto">
                The desk stores the records you enter. Query latency, PoP count, and a 100% uptime SLA are not published on this page.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.2}>
            <div className="mb-16 sm:mb-24">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-light mb-8 sm:mb-12 text-center v4-display">How DNS goes live</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <PanelCard
                  title="Checkout a DNS plan"
                  description="Zone creates stay closed until a DNS plan is on the account. Billing is INR plus GST from the plan registry."
                  icon={<Globe className="w-6 h-6 text-signal" />}
                />
                <PanelCard
                  title="Save zone and records"
                  description="The portal writes inventory and, when configured, sends the change to the DNS backend. Status stays inventory until that backend is serving."
                  icon={<Code className="w-6 h-6 text-signal" />}
                />
                <PanelCard
                  title="Delegate at the registrar"
                  description="Public answers follow only after the registrar points the domain at the nameservers you were given. A city list is not a live fleet."
                  icon={<Shield className="w-6 h-6 text-signal" />}
                />
              </div>
            </div>
          </ScrollReveal>

          <div className="mb-16 sm:mb-24 grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="p-8">
              <h3 className="text-xl font-medium text-white mb-3">Limits</h3>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>No anycast propagation simulator and no competitor latency table.</li>
                <li>GeoDNS, weighted routing, and automatic failover are not claimed here.</li>
                <li>DNSSEC, DoH, and vanity nameservers are confirmed with sales when offered for your zone.</li>
              </ul>
            </PanelCard>
            <PanelCard className="p-8">
              <h3 className="text-xl font-medium text-white mb-3">Next steps</h3>
              <p className="text-sm text-gray-400 mb-4">Questions: {CONTACT.email.support}</p>
              <Link href="/portal/cloud/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                Open the DNS desk <ArrowRight className="h-4 w-4" />
              </Link>
            </PanelCard>
          </div>

          <div className="mb-16 sm:mb-24">
            <ProductPricingSection
              productId="dns"
              hideComparison
              subtitle="INR from the plan registry. These SKUs sell zone inventory. Public resolution still needs registrar delegation."
            />
          </div>
        </div>
      </section>
    </div>
  );
}
