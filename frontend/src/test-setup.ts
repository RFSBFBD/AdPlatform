import './app/core/i18n/dict/analytics-lab';
/**
 * The suite asserts behaviour against the English copy. The product itself is
 * Arabic-first, so without this every spec would read the Arabic dictionary and
 * fail on wording rather than on behaviour. Specs that care about Arabic set the
 * language themselves.
 */
try {
  localStorage.setItem('q-lang', 'en');
} catch {
  /* no storage in this environment: specs keep the default language */
}
