'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type NavUser = { email: string | null };

let navUser: { at: number; promise: Promise<string | null> } | null = null;

function loadNavUser(): Promise<string | null> {
  if (!navUser || Date.now() - navUser.at > 15_000) {
    navUser = {
      at: Date.now(),
      promise: createClient()
        .auth.getUser()
        .then(({ data }) => data.user?.email ?? null)
        .catch(() => null),
    };
  }
  return navUser.promise;
}

/**
 * Auth-aware Sign in / Portal CTA for marketing + VaultHost navbars.
 * Uses getUser() (verified) + onAuthStateChange so logged-in sessions stop showing Sign in.
 */
export function NavAuthCta({
  variant = 'desktop',
  className,
  initialEmail,
}: {
  variant?: 'desktop' | 'mobile' | 'mobile-grid';
  className?: string;
  initialEmail?: string | null;
}) {
  const [user, setUser] = useState<NavUser | null>(
    initialEmail !== undefined ? { email: initialEmail } : null
  );
  const [ready, setReady] = useState(initialEmail !== undefined);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const apply = (email: string | null | undefined) => {
      if (cancelled) return;
      setUser(email ? { email } : null);
      setReady(true);
    };

    void loadNavUser().then(apply);

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') navUser = null;
      apply(session?.user?.email ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!ready) {
    return (
      <span
        className={cn(
          'inline-block text-sm text-text-muted-v4',
          variant === 'mobile-grid' && 'px-3 py-3 text-center rounded-xl',
          className
        )}
        aria-hidden
      >
        …
      </span>
    );
  }

  if (user) {
    const label = user.email ? user.email.split('@')[0] : 'Portal';
    if (variant === 'mobile-grid') {
      return (
        <>
          <Link
            href="/portal"
            className={cn(
              'text-center px-3 py-3 rounded-xl text-sm font-bold',
              className
            )}
            style={{ background: 'hsl(var(--v4-signal))', color: 'hsl(215,35%,6%)' }}
          >
            Open portal
          </Link>
          <Link
            href="/portal/profile"
            className="text-center px-3 py-3 rounded-xl text-sm font-semibold truncate"
            style={{
              background: 'hsl(215,25%,13%)',
              border: '1px solid hsl(215,18%,22%)',
              color: 'hsl(210,20%,88%)',
            }}
            title={user.email || 'Account'}
          >
            {label}
          </Link>
        </>
      );
    }
    if (variant === 'mobile') {
      return (
        <Link
          href="/portal"
          className={cn('block px-4 py-3.5 text-sm font-semibold rounded-xl', className)}
          style={{ color: 'hsl(215,14%,78%)' }}
        >
          Portal{user.email ? ` · ${label}` : ''}
        </Link>
      );
    }
    return (
      <Link
        href="/portal"
        className={cn(
          'text-sm font-medium text-text-secondary-v4 hover:text-text-primary-v4 transition-colors v4-focus-ring rounded-chip px-2 whitespace-nowrap',
          className
        )}
        title={user.email || 'Open portal'}
      >
        Portal
      </Link>
    );
  }

  if (variant === 'mobile-grid') {
    return (
      <>
        <Link
          href="/portal/login"
          className={cn('text-center px-3 py-3 rounded-xl text-sm font-bold', className)}
          style={{ background: 'hsl(var(--v4-signal))', color: 'hsl(215,35%,6%)' }}
        >
          Sign in
        </Link>
        <Link
          href="/portal/signup"
          className="text-center px-3 py-3 rounded-xl text-sm font-semibold"
          style={{
            background: 'hsl(215,25%,13%)',
            border: '1px solid hsl(215,18%,22%)',
            color: 'hsl(210,20%,88%)',
          }}
        >
          Create account
        </Link>
      </>
    );
  }

  if (variant === 'mobile') {
    return (
      <>
        <Link
          href="/portal/login"
          className={cn('block px-4 py-3.5 text-sm font-semibold rounded-xl', className)}
          style={{ color: 'hsl(215,14%,78%)' }}
        >
          Sign in
        </Link>
        <Link
          href="/portal/signup"
          className="block px-4 py-3.5 text-sm font-semibold rounded-xl"
          style={{ color: 'hsl(215,14%,78%)' }}
        >
          Create account
        </Link>
      </>
    );
  }

  return (
    <>
      <Link
        href="/portal/login"
        className={cn(
          'text-sm font-medium text-text-secondary-v4 hover:text-text-primary-v4 transition-colors v4-focus-ring rounded-chip px-2 whitespace-nowrap',
          className
        )}
      >
        Sign in
      </Link>
      <Link
        href="/portal/signup"
        className="text-sm font-medium text-text-secondary-v4 hover:text-text-primary-v4 transition-colors v4-focus-ring rounded-chip px-2 whitespace-nowrap"
      >
        Sign up
      </Link>
    </>
  );
}
