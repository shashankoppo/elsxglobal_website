import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Reseller office | ELSxGlobal' },
  description:
    'Signed-in VaultHost reseller office for customers, orders, services, catalog, storefront, ledger, keys, brand, and webhooks.',
  robots: { index: false, follow: false },
};

export default function ResellerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
