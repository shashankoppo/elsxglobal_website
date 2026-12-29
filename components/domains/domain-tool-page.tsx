import Link from 'next/link';
import { Globe } from 'lucide-react';
import { DomainNav } from '@/components/domains/domain-nav';
import { VhCta, VhFaq } from '@/components/vaulthost/kit';
import { CONTACT } from '@/lib/contact';

export function DomainToolPage({
  active,
  eyebrow,
  title,
  description,
  faqs,
  wide = false,
  children,
}: {
  active: 'search' | 'pricing' | 'transfer' | 'whois';
  wide?: boolean;
  eyebrow: string;
  title: string;
  description: string;
  faqs?: Array<{ question: string; answer: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <DomainNav active={active} />
      <section className="vh-hero">
        <div className="mx-auto max-w-4xl px-4 pb-28 pt-12 text-center sm:px-6 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs text-text-muted-v4">
            <Link href="/vaulthost/" className="hover:text-text-primary-v4">VaultHost</Link> / <Link href="/vaulthost/domains/" className="hover:text-text-primary-v4">Domains</Link>
          </nav>
          <span className="vh-eyebrow"><Globe className="h-3.5 w-3.5" aria-hidden />{eyebrow}</span>
          <h1 className="v4-display mt-5 text-4xl leading-[1.08] text-text-primary-v4 sm:text-5xl">{title}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-text-secondary-v4 sm:text-lg">{description}</p>
        </div>
      </section>
      <div className={`relative z-10 -mt-16 mx-auto px-4 pb-16 sm:px-6 lg:px-8 ${wide ? 'max-w-7xl' : 'max-w-4xl'}`}>{children}</div>
      {faqs?.length ? <div className="border-t border-hairline"><VhFaq faqs={faqs} /></div> : null}
      <VhCta
        title="Manage every domain in one place"
        body={`Need help? ${CONTACT.email.support} · ${CONTACT.phone.primary}`}
        primary={{ href: '/vaulthost/domains/', label: 'Find a domain' }}
        secondary={{ href: '/portal/domains/', label: 'Open domain manager' }}
      />
    </div>
  );
}
