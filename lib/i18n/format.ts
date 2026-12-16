/**
 * Locale / money formatting SSOT.
 * Settlement currency is always INR. Product copy remains English (en-IN).
 */

export type AppLocale = 'en-IN' | 'en-GB' | 'en-US';

export const DEFAULT_LOCALE: AppLocale = 'en-IN';

export function formatInr(
  amountInr: number,
  locale: AppLocale = DEFAULT_LOCALE
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amountInr % 1 === 0 ? 0 : 2,
  }).format(Number(amountInr) || 0);
}

export function formatPaise(
  amountPaise: number,
  locale: AppLocale = DEFAULT_LOCALE
): string {
  return formatInr(Number(amountPaise || 0) / 100, locale);
}

export function formatDateTime(
  iso: string | Date,
  locale: AppLocale = DEFAULT_LOCALE,
  timeZone = 'Asia/Kolkata'
): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(d);
}
