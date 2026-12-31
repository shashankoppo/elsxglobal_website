'use client';

import Link from 'next/link';
import { Shield } from 'lucide-react';
import { Logo } from '@/components/site/logo';

export function AuthScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] overflow-y-auto flex items-start sm:items-center justify-center px-4 py-6 sm:py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
            <Logo className="h-9 w-9" />
            <span className="text-xl font-semibold">
              ELS<span className="text-primary">x</span>Global
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-2">{subtitle}</p>
        </div>
        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">{children}</div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
          <Shield className="h-3.5 w-3.5" />
          Password, email code, and authenticator TOTP. This sign-in page does not offer enterprise SSO.
        </div>
      </div>
    </div>
  );
}

export function AuthError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3" role="alert">
      {message}
    </div>
  );
}

export function AuthNotice({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="text-sm text-green-600 bg-green-500/5 border border-green-500/20 rounded-lg p-3" role="status">
      {message}
    </div>
  );
}

export const authInputClass =
  'w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40';
