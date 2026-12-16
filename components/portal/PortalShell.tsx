'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type PortalPersona = 'customer' | 'partner' | 'reseller' | 'investor';

const PERSONAS: Array<{ id: PortalPersona; label: string; href: string }> = [
  { id: 'customer', label: 'Customer', href: '/portal' },
  { id: 'partner', label: 'Partner', href: '/portal/partners' },
  { id: 'reseller', label: 'Reseller', href: '/portal/reseller' },
  { id: 'investor', label: 'Deal rooms', href: '/portal/deal-room' },
];

export function detectPersona(pathname: string): PortalPersona {
  if (pathname.startsWith('/portal/reseller')) return 'reseller';
  if (pathname.startsWith('/portal/partners')) return 'partner';
  if (
    pathname.startsWith('/portal/deal-room') ||
    pathname.startsWith('/portal/data-room')
  ) {
    return 'investor';
  }
  return 'customer';
}

export function PortalShell({
  children,
  breadcrumbs,
}: {
  children: React.ReactNode;
  breadcrumbs?: Array<{ href?: string; label: string }>;
}) {
  const pathname = usePathname() || '/portal';
  const active = detectPersona(pathname);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {PERSONAS.map((p) => (
          <Link
            key={p.id}
            href={p.href}
            className={`rounded-md border px-2.5 py-1 ${
              active === p.id
                ? 'border-signal text-foreground bg-signal/10'
                : 'border-border text-muted-foreground hover:bg-muted/40'
            }`}
          >
            {p.label}
          </Link>
        ))}
        <Link
          href="/portal/manage"
          className="rounded-md border border-border px-2.5 py-1 text-muted-foreground hover:bg-muted/40 ml-auto"
        >
          Manage apps
        </Link>
      </div>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="text-xs text-muted-foreground flex flex-wrap gap-1">
          {breadcrumbs.map((b, i) => (
            <span key={`${b.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span>/</span>}
              {b.href ? (
                <Link href={b.href} className="text-signal underline">
                  {b.label}
                </Link>
              ) : (
                <span>{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      {children}
    </div>
  );
}
