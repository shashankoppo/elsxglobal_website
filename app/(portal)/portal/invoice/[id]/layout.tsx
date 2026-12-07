import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Invoice | Client Portal',
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [];
}

export default function InvoiceDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
