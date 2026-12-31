'use client';

import { usePathname } from 'next/navigation';
import { ConsoleTabs } from '@/components/console/ConsoleKit';

const BILLING_TABS = [
  { href: '/portal/billing', label: 'Overview' },
  { href: '/portal/billing/orders', label: 'Orders' },
  { href: '/portal/invoice', label: 'Invoices' },
  { href: '/portal/quotes', label: 'Quotes' },
  { href: '/portal/credit-notes', label: 'Credit notes' },
  { href: '/portal/usage', label: 'Usage charges' },
  { href: '/portal/billing/wallet', label: 'Wallet' },
  { href: '/portal/billing/subscriptions', label: 'Subscriptions' },
  { href: '/portal/billing/return', label: 'Payment return' },
] as const;

function tabActive(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (href === '/portal/billing') return path === '/portal/billing';
  if (href === '/portal/invoice') return path === '/portal/invoice' || path.startsWith('/portal/invoice/');
  if (href === '/portal/quotes') return path === '/portal/quotes' || path.startsWith('/portal/quotes/');
  if (href === '/portal/credit-notes') return path === '/portal/credit-notes' || path.startsWith('/portal/credit-notes/');
  return path === href || path.startsWith(`${href}/`);
}

export function BillingDeskTabs() {
  const pathname = usePathname() || '';
  return (
    <ConsoleTabs
      items={BILLING_TABS.map((tab) => ({
        href: tab.href,
        label: tab.label,
        active: tabActive(pathname, tab.href),
      }))}
    />
  );
}
