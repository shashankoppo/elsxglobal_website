import { createBrowserClient } from '@supabase/ssr';
import { getAuthCookieOptions } from '@/lib/supabase/auth-cookie';
import { resilientFetch } from '@/lib/http/resilientFetch';

export function createClient() {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';

  // Browser: always same-origin. Next.js rewrites proxy /auth|/rest|/storage|/realtime
  // to the internal gateway. This avoids CSP/CORS failures when apex vs www diverge
  // from NEXT_PUBLIC_SUPABASE_URL (e.g. elsxglobal.com page → www.elsxglobal.com Auth).
  if (typeof window !== 'undefined') {
    url = window.location.origin;
  } else if (
    !url ||
    url.includes('placeholder') ||
    url.includes('api-gw') ||
    url.includes('kong') ||
    url.includes('envoy')
  ) {
    url = process.env.SUPABASE_URL || 'http://api-gw:8000';
  }

  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!rawKey) {
    console.error('CRITICAL: NEXT_PUBLIC_SUPABASE_ANON_KEY is not set');
  }
  const key = rawKey && !rawKey.includes('placeholder') ? rawKey : 'placeholder';

  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : undefined;

  return createBrowserClient(url, key, {
    cookieOptions: getAuthCookieOptions(hostname),
    global: { fetch: resilientFetch },
    auth: {
      experimental: { passkey: true },
    },
  });
}
