import Link from 'next/link';

const LINKS = [
  { id: 'search', label: 'Find a domain', href: '/vaulthost/domains/' },
  { id: 'pricing', label: 'Pricing', href: '/vaulthost/domains/#pricing' },
  { id: 'transfer', label: 'Transfer', href: '/vaulthost/domains/transfer/' },
  { id: 'whois', label: 'WHOIS lookup', href: '/vaulthost/domains/whois/' },
  { id: 'dns', label: 'DNS hosting', href: '/vaulthost/dns/' },
  { id: 'manage', label: 'My domains', href: '/portal/domains/' },
] as const;

export function DomainNav({ active }: { active: (typeof LINKS)[number]['id'] }) {
  return (
    <nav aria-label="Domains" className="border-b border-hairline bg-ink-surface">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1 overflow-x-auto">
        {LINKS.map((link) => (
          <Link
            key={link.id}
            href={link.href}
            aria-current={link.id === active ? 'page' : undefined}
            className={`whitespace-nowrap px-3 py-3 text-sm border-b-2 transition-colors ${
              link.id === active
                ? 'border-signal text-text-primary-v4 font-medium'
                : 'border-transparent text-text-secondary-v4 hover:text-text-primary-v4'
            }`}
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
