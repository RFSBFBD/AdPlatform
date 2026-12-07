/**
 * User-facing date, written in the language the page is in.
 *
 * Angular's `date` pipe formats with the app locale (en-US unless locales are registered),
 * so an Arabic screen showed "Dec 9, 2026". Arabic screens get Arabic month names instead.
 */
export function formatLocalDate(value: string | Date | null | undefined, lang: 'ar' | 'en'): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
