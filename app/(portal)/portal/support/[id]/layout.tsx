import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Support Ticket | Client Portal',
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [];
}

export default function SupportDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
