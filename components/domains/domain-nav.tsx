import Link from 'next/link';

const LINKS = [
  { id: 'search', label: 'Find a domain', href: '/vaulthost/domains/' },
  { id: 'pricing', label: 'Pricing', href: '/vaulthost/domains/pricing/' },
  { id: 'transfer', label: 'Transfer', href: '/vaulthost/domains/transfer/' },
  { id: 'whois', label: 'WHOIS lookup', href: '/vaulthost/domains/whois/' },
  { id: 'dns', label: 'DNS hosting', href: '/vaulthost/dns/' },
  { id: 'manage', label: 'My domains', href: '/portal/domains/' },
] as const;

export function DomainNav({ active }: { active: (typeof LINKS)[number]['id'] }) {
  return (
    <nav aria-label="Domains" className="vh-subnav">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <span className="hidden shrink-0 text-sm font-semibold text-text-primary-v4 lg:block">Domains</span>
        <div className="flex min-w-0 flex-1 overflow-x-auto">
          {LINKS.map((link) => (
            <Link key={link.id} href={link.href} aria-current={link.id === active ? 'page' : undefined}>
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
