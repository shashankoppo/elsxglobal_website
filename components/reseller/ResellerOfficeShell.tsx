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
    <div className="console-shell">
      <header className="console-topbar">
        <div className="flex items-center gap-3 min-w-0">
          <Logo />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-tight">Reseller office</p>
            <p className="text-[11px] text-muted-foreground truncate">Customers, catalog, website, ledger, keys</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
          <button
            type="button"
            className="md:hidden rounded border border-border px-2 py-1"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? 'Close' : 'Desks'}
          </button>
          <Link href="/portal/" className="text-muted-foreground hover:text-foreground">
            Portal
          </Link>
          <Link href="/portal/reseller/" className="text-muted-foreground hover:text-foreground">
            Compact console
          </Link>
        </div>
      </header>
      <div className="flex min-h-[calc(100dvh-2.5rem)]">
        <aside
          className={`${
            mobileOpen ? 'block' : 'hidden'
          } md:flex console-rail !w-56 shrink-0 flex-col py-2`}
        >
          {RESELLER_CONSOLE_NAV.map((group) => (
            <div key={group.id}>
              <p className="console-section-label">{group.label}</p>
              {group.items.map((item) => {
                const href = resellerOfficeHref(item.tab);
                const active = pathname.startsWith('/reseller') && tab === item.tab;
                return (
                  <Link
                    key={item.tab}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className="console-nav-link"
                    data-active={active || undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </aside>
        <main className="console-page flex-1 min-w-0 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
