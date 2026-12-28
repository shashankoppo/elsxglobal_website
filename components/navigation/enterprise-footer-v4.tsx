'use client';

import Link from 'next/link';
import { Twitter, Linkedin, Github, Mail, MapPin, Phone, ExternalLink, ArrowRight } from 'lucide-react';
import { Logo } from '@/components/ui/logo';
import { Button } from '@/components/ui/button';
import { useLead } from '@/components/site/lead-context';
import {
  ENTERPRISE_MENU, VAULTHOST_MENU, INDUSTRIES_MENU, COMPANY_MENU,
} from '@/lib/nav-config';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { HashtagRail } from '@/components/seo/HashtagRail';
import { AnimatedIcon } from '@/components/seo/AnimatedIcon';
import { PublicTrustBadges } from '@/components/site/PublicTrustBadges';

function FooterLink({ href, label }: { href: string; label: string }) {
  const isExternal = href.startsWith('http');
  return (
    <Link
      href={href}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="text-sm text-text-muted-v4 hover:text-signal transition-colors duration-200"
    >
      {label}
    </Link>
  );
}

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h4 className="v4-readout text-[10px] uppercase tracking-widest text-text-secondary-v4 mb-3">{title}</h4>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.href + l.label}>
            <FooterLink href={l.href} label={l.label} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EnterpriseFooterV4() {
  const { openLead } = useLead();

  const engineLinks = [
    { label: 'ELSxTech (Engineering)', href: '/elsxtech' },
    { label: 'ELSxBPO (Automation)', href: '/elsxbpo' },
    { label: 'ELSxKPO (Intelligence)', href: '/elsxkpo' },
    { label: 'ELSxConsultancy (Strategy)', href: '/elsxconsultancy' },
    { label: 'VaultHost Cloud', href: '/vaulthost' },
    { label: 'Partner programs', href: '/partners' },
  ];
  const serviceLinks = ENTERPRISE_MENU.columns[0].items
    .concat(ENTERPRISE_MENU.columns[1].items.slice(0, 3))
    .map((i) => ({ label: i.label, href: i.href }));
  const cloudLinks = ENTERPRISE_MENU.columns[2].items
    .concat(ENTERPRISE_MENU.columns[3].items.slice(0, 3))
    .map((i) => ({ label: i.label, href: i.href }));
  const resourceLinks = COMPANY_MENU.columns[1].items
    .map((i) => ({ label: i.label, href: i.href }));
  const industryLinks = INDUSTRIES_MENU.columns[0].items
    .concat(INDUSTRIES_MENU.columns[2].items.slice(0, 3))
    .map((i) => ({ label: i.label, href: i.href }));
  const vaultHostLinks = [
    { label: 'VaultWorkers', href: '/vaulthost/workers' },
    { label: 'Object Storage', href: '/vaulthost/storage' },
    { label: 'Managed DB', href: '/vaulthost/managed-databases' },
    { label: 'VaultDNS', href: '/vaulthost/dns' },
    { label: 'AI Gateway', href: '/vaulthost/ai-gateway' },
    { label: 'Zero Trust', href: '/vaulthost/zero-trust' },
    { label: 'All Cloud Products', href: '/vaulthost' },
  ];
  const companyLinks = COMPANY_MENU.columns[0].items
    .map((i) => ({ label: i.label, href: i.href }));

  return (
    <footer className="bg-ink border-t border-hairline">
      {/* CTA + Newsletter band */}
      <div className="border-b border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <h3 className="text-xl font-semibold mb-1 text-text-primary-v4">Ready to build something great?</h3>
              <p className="text-sm text-text-secondary-v4">Book a strategy consultation or request a proposal.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 lg:justify-end">
              <Button onClick={() => openLead('consultation')} className="v4-btn-primary">
                Book Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button variant="outline" onClick={() => openLead('proposal')} className="v4-btn-secondary">
                Request Proposal
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Brand + Newsletter */}
          <div className="lg:col-span-4">
            <div className="mb-3">
              <Logo href="/" />
            </div>
            <p className="text-sm text-text-secondary-v4 max-w-sm mb-4 leading-relaxed">
              Enterprise technology partner delivering custom software, cloud, AI,
              and digital solutions across India and globally.
            </p>
            <PublicTrustBadges className="mb-4" />

            <div className="max-w-sm space-y-2">
              <p className="v4-readout text-[10px] uppercase tracking-widest text-text-secondary-v4">
                Contact
              </p>
              <p className="text-sm text-text-secondary-v4">
                There is no newsletter list. Email {CONTACT.email.general} or use the contact form.
              </p>
              <Link href="/contact" className="inline-flex items-center gap-2 text-sm text-signal hover:underline">
                Contact <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Contact info */}
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>{['Jabalpur (registered office)', ...listOffices().map((office) => office.city)].join(' | ')}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                <span>{CONTACT.phone.primary}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <a href={`mailto:${CONTACT.email.general}`} className="hover:text-signal transition-colors">{CONTACT.email.general}</a>
              </div>
            </div>
          </div>

          {/* Column link grid: grid-cols-2 lg:grid-cols-4 */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <FooterColumn title="Core Engines" links={engineLinks} />
            <FooterColumn title="Development" links={serviceLinks} />
            <FooterColumn title="Cloud & Systems" links={cloudLinks} />
            <FooterColumn title="Industries" links={industryLinks} />
          </div>
        </div>

        {/* Second row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-8 mt-8 pt-8 v4-hr">
          <FooterColumn title="VaultHost Cloud" links={vaultHostLinks} />
          <FooterColumn title="Company" links={companyLinks} />
          <FooterColumn title="Resources" links={resourceLinks} />
        </div>

        {/* Ecosystem Bar */}
        <div className="mt-8 pt-6 v4-hr">
          <h4 className="v4-readout text-[10px] uppercase tracking-widest text-text-muted-v4 mb-2">
            EvolucentSphere Ecosystem
          </h4>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {[
              { label: 'EvolucentSphere Pvt. Ltd.', href: 'https://evolucentsphere.com', external: true, desc: 'Parent Company' },
              { label: 'ELSxSoftware', href: 'https://evolucentsphere.com/elsxsoftwareoverload', external: true, desc: 'Software Division' },
              { label: 'ELSxTech', href: 'https://elsxtech.blogspot.com', external: true, desc: 'Tech Consulting' },
              { label: 'VaultHost', href: '/vaulthost', external: false, desc: 'Hosting Infrastructure' },
            ].map((e) => (
              <a
                key={e.label}
                href={e.href}
                {...(e.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="group inline-flex items-center gap-1.5 text-sm text-text-muted-v4 hover:text-signal transition-colors"
              >
                {e.label}
                <span className="text-xs text-text-muted-v4/60">({e.desc})</span>
                {e.external && (
                  <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </a>
            ))}
          </div>
        </div>

        <div className="mt-8 pt-6 v4-hr">
          <HashtagRail topics={['software', 'hosting', 'ai']} className="mb-6" />
        </div>

        {/* Social + Bottom */}
        <div className="mt-2 flex flex-col-reverse sm:flex-row items-center sm:items-start justify-between gap-4">
          <p className="text-xs text-text-muted-v4 text-center sm:text-left">
            &copy; {new Date().getFullYear()} ELSxGlobal, a division of EvolucentSphere Pvt. Ltd. All rights reserved.
          </p>
          <div className="flex items-center gap-3 flex-wrap justify-center sm:justify-start">
            <a href={CONTACT.social.twitter} target="_blank" rel="noopener noreferrer" aria-label="ELSxGlobal on X" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
              <AnimatedIcon icon={Twitter} className="h-4 w-4" />
            </a>
            <a href={CONTACT.social.linkedin} target="_blank" rel="noopener noreferrer" aria-label="ELSxGlobal on LinkedIn" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
              <AnimatedIcon icon={Linkedin} className="h-4 w-4" />
            </a>
            <a href={CONTACT.social.github} target="_blank" rel="noopener noreferrer" aria-label="ELSxGlobal on GitHub" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
              <AnimatedIcon icon={Github} className="h-4 w-4" />
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted-v4 justify-center sm:justify-start">
            <Link href="/portal" className="hover:text-signal transition-colors">Client Portal</Link>
            <Link href="/privacy" className="hover:text-signal transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-signal transition-colors">Terms of Service</Link>
            <Link href="/vaulthost/status" className="hover:text-signal transition-colors">Status</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
