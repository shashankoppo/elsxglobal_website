import { ShieldCheck, Shield, Lock, FileCheck } from 'lucide-react';
import { PanelCard } from './panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

const COMPLIANCE_DATA = [
  {
    icon: ShieldCheck,
    name: 'ISO 27001-aligned',
    desc: 'Control design follows ISO 27001. A facility certificate is not claimed here.',
  },
  {
    icon: FileCheck,
    name: 'PCI-DSS via Razorpay',
    desc: 'Card payments use PCI-DSS compliant processing via Razorpay.',
  },
  {
    icon: Lock,
    name: 'HIPAA / ABDM readiness',
    desc: 'Healthcare builds can follow HIPAA and ABDM patterns. A BAA is scoped per engagement.',
  },
  {
    icon: Shield,
    name: 'GDPR / DPDP',
    desc: 'Privacy controls for India and cross-border processing, scoped in the contract.',
  },
];

export function ComplianceSection() {
  return (
    <section className="v4-section-sm bg-ink-surface border-y border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="text-center mb-10">
          <h2 className="text-2xl v4-display text-text-primary-v4">Compliance wording</h2>
          <p className="mt-2 text-text-secondary-v4 text-sm">
            Public copy uses ISO 27001-aligned. Facility certificates are not claimed here.
          </p>
        </ScrollReveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {COMPLIANCE_DATA.map((item, i) => (
            <ScrollReveal key={item.name} animation="fade-up" delay={i * 80} className="h-full">
              <PanelCard className="p-5 flex items-start gap-4 h-full">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-panel border border-hairline bg-ink-surface-2 text-text-primary-v4">
                  <item.icon className="h-5 w-5 text-signal" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-text-primary-v4">{item.name}</h4>
                  <p className="text-xs text-text-muted-v4 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </PanelCard>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
