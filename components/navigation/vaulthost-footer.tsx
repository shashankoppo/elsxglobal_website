'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Server,
  Mail,
  MapPin,
  Phone,
  Twitter,
  Linkedin,
  Github,
} from 'lucide-react';
import { VaultHostLogo } from '@/components/ui/logo';
import { LiveStatusChip } from '@/components/navigation/live-status-chip';
import { VAULTHOST_MENU } from '@/lib/nav-config';
import { CONTACT } from '@/lib/contact';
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

export function VaultHostFooter() {
  return (
    <footer className="bg-ink border-t border-hairline">
      {/* CTA band */}
      <div className="border-b border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <h3 className="text-xl font-semibold mb-1 text-text-primary-v4">Ready to launch your infrastructure?</h3>
              <p className="text-sm text-text-secondary-v4">Domains, hosting, and cloud services with INR billing and local support.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 lg:justify-end">
              <Link href="/vaulthost/pricing" className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-btn v4-btn-primary text-sm font-medium">
                View Plans <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact" className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium">
                Contact Sales
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Brand + Newsletter */}
          <div className="lg:col-span-4">
            <div className="mb-3">
              <VaultHostLogo href="/vaulthost/" />
            </div>
            <p className="text-sm text-text-secondary-v4 max-w-sm mb-4 leading-relaxed">
              India-first hosting and cloud infrastructure with INR billing and local engineering support.
            </p>
            <PublicTrustBadges className="mb-4" />
            <div className="flex items-center gap-2 mb-4 text-signal">
              <AnimatedIcon icon={Server} className="h-5 w-5" label="VaultHost" />
              <span className="text-xs font-semibold tracking-wide">VaultHost Cloud</span>
            </div>
            <HashtagRail topics={['hosting', 'devops', 'security']} className="mb-4" />

            <div className="max-w-sm mb-4 space-y-2">
              <p className="v4-readout text-[10px] uppercase tracking-widest text-text-secondary-v4">
                Contact
              </p>
              <p className="text-sm text-text-secondary-v4">
                Questions about your account? Email {CONTACT.email.support} or open a ticket in the portal.
              </p>
              <Link href="/contact" className="inline-flex items-center gap-2 text-sm text-signal hover:underline">
                Contact <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Contact info */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <Link href="/locations/" className="hover:text-text-primary-v4">Our offices</Link>
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                <a href={`tel:${CONTACT.phone.primary.replace(/\s+/g, '')}`} className="hover:text-signal transition-colors">{CONTACT.phone.primary}</a>
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted-v4">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <a href={`mailto:${CONTACT.email.support}`} className="hover:text-signal transition-colors">{CONTACT.email.support}</a>
              </div>
            </div>

            {/* Social */}
            <div className="flex flex-wrap items-center gap-3 mt-4">
              <a href="https://twitter.com/elsxglobal" target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
                <Twitter className="h-4 w-4" />
              </a>
              <a href="https://linkedin.com/company/elsxglobal" target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
                <Linkedin className="h-4 w-4" />
              </a>
              <a href="https://github.com/elsxglobal" target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-chip border border-hairline bg-ink-surface-2 text-text-muted-v4 hover:text-signal hover:border-hairline-2 transition-colors">
                <Github className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Column link grid: grid-cols-2 lg:grid-cols-4 */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {VAULTHOST_MENU.columns.slice(0, 4).map((col) => (
              <div key={col.heading}>
                <p className="v4-readout text-[10px] uppercase tracking-widest text-text-secondary-v4 mb-3">{col.heading}</p>
                <ul className="space-y-2">
                  {col.items.slice(0, 6).map((item) => (
                    <li key={item.href}>
                      <FooterLink href={item.href} label={item.label} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-10 pt-6 v4-hr flex flex-col-reverse sm:flex-row items-center sm:items-start justify-between gap-4">
          <p className="text-xs text-text-muted-v4 text-center sm:text-left">
            &copy; {new Date().getFullYear()} VaultHost, an ELSxGlobal product. Powered by EvolucentSphere.
          </p>
          <div className="flex items-center gap-4 flex-wrap justify-center sm:justify-start">
            <LiveStatusChip />
            <Link href="/privacy" className="text-xs text-text-muted-v4 hover:text-signal transition-colors">Privacy</Link>
            <Link href="/terms" className="text-xs text-text-muted-v4 hover:text-signal transition-colors">Terms</Link>
            <Link href="/vaulthost/legal/sla" className="text-xs text-text-muted-v4 hover:text-signal transition-colors">SLA</Link>
            <Link href="/vaulthost/status" className="text-xs text-text-muted-v4 hover:text-signal transition-colors">Status</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
