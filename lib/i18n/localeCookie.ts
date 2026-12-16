import { resolveLocale, type AppLocale, DEFAULT_LOCALE } from '@/lib/i18n';

export const LOCALE_COOKIE = 'vh_locale';

export function readLocaleFromCookieHeader(cookieHeader: string | null): AppLocale {
  if (!cookieHeader) return DEFAULT_LOCALE;
  const match = cookieHeader.match(/(?:^|;\s*)vh_locale=([^;]+)/);
  return resolveLocale(match?.[1] ? decodeURIComponent(match[1]) : null);
}

export function localeCookieSetHeader(locale: AppLocale): string {
  return `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}
