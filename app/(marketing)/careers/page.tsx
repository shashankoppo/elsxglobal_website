import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';

export default function CareersPage() {
  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="Careers"
        description="ELSxGlobal hires for engineering, operations, and customer delivery when a role is actually open. This page does not invent headcount, offices, or employee quotes."
        eyebrow="Careers"
      />

      <section className="v4-section">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <PanelCard className="p-6 space-y-3">
            <h2 className="text-xl font-bold">Open positions</h2>
            <p className="text-sm text-text-secondary-v4">
              No roles are published on this page right now. If a vacancy opens, it will be listed here with the real location and team.
            </p>
          </PanelCard>
          <PanelCard className="p-6 space-y-3">
            <h2 className="text-xl font-bold">General application</h2>
            <p className="text-sm text-text-secondary-v4">
              Send a resume to {CONTACT.email.general} or use the contact form. We reply from the published support channels only.
            </p>
            <Link href="/contact" className="v4-btn-primary rounded-btn px-4 py-2 text-sm inline-flex items-center gap-2">
              Contact <ArrowRight className="w-4 h-4" />
            </Link>
          </PanelCard>
        </div>
      </section>
    </main>
  );
}
