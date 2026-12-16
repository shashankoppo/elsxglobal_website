import { enIN, type Dictionary } from '@/lib/i18n/dictionaries/en-IN';
import { DEFAULT_LOCALE, type AppLocale } from '@/lib/i18n/format';

const DICTS: Partial<Record<AppLocale, Dictionary>> = {
  'en-IN': enIN,
};

/** Resolve dictionary. Unsupported locales fall back to en-IN (no silent wrong language). */
export function t(locale: AppLocale = DEFAULT_LOCALE): Dictionary {
  return DICTS[locale] || enIN;
}

export { enIN, DEFAULT_LOCALE };
export type { Dictionary, AppLocale };
export { formatInr, formatPaise, formatDateTime } from '@/lib/i18n/format';
