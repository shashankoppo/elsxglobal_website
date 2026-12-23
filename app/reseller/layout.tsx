import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Reseller office | ELSxGlobal' },
  description: 'VaultHost reseller office for customers, catalog, storefront, ledger, and module packs.',
  robots: { index: false, follow: false },
};

export default function ResellerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
