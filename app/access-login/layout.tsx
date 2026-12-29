import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

export default function AccessLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
