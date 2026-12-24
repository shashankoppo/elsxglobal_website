'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Logo } from '@/components/site/logo';
import {
  RESELLER_CONSOLE_NAV,
  isResellerConsoleTab,
  resellerOfficeHref,
} from '@/lib/modules/reseller/console-nav';

export function ResellerOfficeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') || 'overview';
  const tab = isResellerConsoleTab(rawTab) ? rawTab : 'overview';
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="text-sm font-semibold">Reseller office</p>
            <p className="text-xs text-muted-foreground">
              Customers, catalog, storefront, ledger, keys, and brand
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            className="md:hidden rounded border border-border px-3 py-1.5"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? 'Close desks' : 'Desks'}
          </button>
          <Link href="/portal/" className="text-signal">
            Portal
          </Link>
          <Link href="/portal/reseller/" className="text-signal">
            Compact console
          </Link>
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-57px)]">
        <aside
          className={`${
            mobileOpen ? 'block' : 'hidden'
          } md:block w-56 shrink-0 border-r border-border p-3 space-y-4`}
        >
          {RESELLER_CONSOLE_NAV.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-3 text-[11px] uppercase tracking-wide text-muted-foreground">{group.label}</p>
              {group.items.map((item) => {
                const href = resellerOfficeHref(item.tab);
                const active = pathname.startsWith('/reseller') && tab === item.tab;
                return (
                  <Link
                    key={item.tab}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded px-3 py-2 text-sm ${
                      active ? 'bg-signal text-black font-semibold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </aside>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
