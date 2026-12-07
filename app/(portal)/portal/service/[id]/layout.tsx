import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Service Details | Client Portal',
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  // User-scoped IDs — rendered on demand
  return [];
}

export default function ServiceDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
