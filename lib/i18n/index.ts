import { enIN, type Dictionary } from '@/lib/i18n/dictionaries/en-IN';
import { enGB } from '@/lib/i18n/dictionaries/en-GB';
import { enUS } from '@/lib/i18n/dictionaries/en-US';
import { DEFAULT_LOCALE, type AppLocale } from '@/lib/i18n/format';

const DICTS: Partial<Record<AppLocale, Dictionary>> = {
  'en-IN': enIN,
  'en-GB': enGB,
  'en-US': enUS,
};

/** Resolve dictionary. Unsupported locales fall back to en-IN. */
export function t(locale: AppLocale = DEFAULT_LOCALE): Dictionary {
  return DICTS[locale] || enIN;
}

export function resolveLocale(input?: string | null): AppLocale {
  const v = String(input || '').trim();
  if (v === 'en-GB' || v === 'en-US' || v === 'en-IN') return v;
  if (v.toLowerCase().startsWith('en-gb')) return 'en-GB';
  if (v.toLowerCase().startsWith('en-us')) return 'en-US';
  return DEFAULT_LOCALE;
}

export { enIN, enGB, enUS, DEFAULT_LOCALE };
export type { Dictionary, AppLocale };
export { formatInr, formatPaise, formatDateTime } from '@/lib/i18n/format';
export {
  LOCALE_COOKIE,
  readLocaleFromCookieHeader,
  localeCookieSetHeader,
} from '@/lib/i18n/localeCookie';
