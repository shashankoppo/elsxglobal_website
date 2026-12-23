'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Logo } from '@/components/site/logo';

const NAV: Array<{ tab: string; label: string }> = [
  { tab: 'overview', label: 'Overview' },
  { tab: 'customers', label: 'Customers' },
  { tab: 'orders', label: 'Orders' },
  { tab: 'services', label: 'Services' },
  { tab: 'catalog', label: 'Catalog' },
  { tab: 'storefront', label: 'Storefront' },
  { tab: 'ledger', label: 'Ledger' },
  { tab: 'keys', label: 'API keys' },
  { tab: 'brand', label: 'Brand kit' },
  { tab: 'webhooks', label: 'Webhooks' },
  { tab: 'modules', label: 'Modules' },
  { tab: 'downloads', label: 'Downloads' },
  { tab: 'sync', label: 'Sync' },
  { tab: 'audit', label: 'Audit' },
  { tab: 'docs', label: 'Docs' },
];

export function ResellerOfficeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'overview';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="text-sm font-semibold">Reseller office</p>
            <p className="text-xs text-muted-foreground">Customers, catalog, storefront, ledger, and packs</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/portal/" className="text-signal">
            Portal
          </Link>
          <Link href="/vaulthost/downloads/" className="text-signal">
            Downloads
          </Link>
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-57px)]">
        <aside className="w-52 shrink-0 border-r border-border p-3 space-y-1 hidden md:block">
          {NAV.map((item) => {
            const href = item.tab === 'overview' ? '/reseller/' : `/reseller/?tab=${item.tab}`;
            const active = pathname.startsWith('/reseller') && tab === item.tab;
            return (
              <Link
                key={item.tab}
                href={href}
                className={`block rounded px-3 py-2 text-sm ${
                  active ? 'bg-signal text-black font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </aside>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
