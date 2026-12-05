/**
 * Dictionaries that ship with a lazy-loaded feature page.
 *
 * They are kept outside I18nService so a dictionary module can register itself at import time
 * without importing the service (that would be a cycle). The service reads these maps on every lookup.
 */
export const EXTRA_AR: Record<string, string> = {};
export const EXTRA_EN: Record<string, string> = {};

/** Merge one feature dictionary. Safe to call more than once with the same maps. */
export function registerDict(ar: Record<string, string>, en: Record<string, string>): void {
  Object.assign(EXTRA_AR, ar);
  Object.assign(EXTRA_EN, en);
}
