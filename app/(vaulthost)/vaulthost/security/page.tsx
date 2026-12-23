import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { ArrowRight, Shield } from 'lucide-react';
import { getClaim } from '@/lib/claims';

export default function SecurityPage() {
  const sla = getClaim('uptime_sla');
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultHost Security"
        title={<>WAF policy console. <span className="text-signal">Fleet claims stay unpublished</span></>}
        description="ISO 27001-aligned controls. Payments via PCI-DSS compliant processing on Razorpay. A global scrubbing network, SOC 2 Type II audit, and ISO 27001 certification are not claimed on this site."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-6 md:grid-cols-2">
          <PanelCard className="p-8">
            <h2 className="text-xl font-semibold text-text-primary-v4 flex items-center gap-2">
              <Shield className="h-5 w-5 text-signal" /> VaultWAF
            </h2>
            <p className="text-text-secondary-v4 mt-3 text-sm leading-relaxed">
              Buyers get a WAF policy console: OWASP Core metadata, detect or block mode, and a mirrored security-rules table.
              Live edge push stays manual until the adapter is online. nginx rate-limit is not a WAF fleet.
            </p>
          </PanelCard>
          <PanelCard className="p-8">
            <h2 className="text-xl font-semibold text-text-primary-v4">What is not sold here</h2>
            <p className="text-text-secondary-v4 mt-3 text-sm leading-relaxed">
              Threat volume, block rate, and breach counts are not published. Platform availability target is {sla?.value ?? '99.9%'} ({sla?.status ?? 'target'}). Measured 90-day history is not published.
            </p>
            <Link href="/vaulthost/legal/sla" className="inline-flex items-center gap-2 mt-5 text-sm text-signal">
              Read the SLA <ArrowRight className="h-4 w-4" />
            </Link>
          </PanelCard>
        </div>
      </section>

      <ProductPricingSection
        productId="waf"
        title="VaultWAF beta pricing"
        subtitle="INR billing from the plan registry. Checkout asks you to confirm beta scope before payment."
        hideComparison
      />
    </div>
  );
}
