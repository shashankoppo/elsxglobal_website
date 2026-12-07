import type { CookieOptions } from '@supabase/ssr';

export const AUTH_COOKIE_NAME = 'elsxglobal-auth-token';

/** CookieOptions plus Supabase SSR cookie name (not in SerializeOptions). */
export type AuthCookieOptions = CookieOptions & { name: string };

/**
 * Shared cookie options for browser + middleware.
 * Use parent domain on production so apex and www share the session
 * (prevents "logged out in a few seconds" when the host flips).
 */
export function getAuthCookieOptions(hostname?: string | null): AuthCookieOptions {
  const host = (hostname || '').toLowerCase().split(':')[0];
  const isProdBrand =
    host === 'elsxglobal.com' ||
    host.endsWith('.elsxglobal.com');

  return {
    name: AUTH_COOKIE_NAME,
    path: '/',
    sameSite: 'lax',
    secure: isProdBrand || process.env.NODE_ENV === 'production',
    ...(isProdBrand ? { domain: '.elsxglobal.com' } : {}),
  };
}
