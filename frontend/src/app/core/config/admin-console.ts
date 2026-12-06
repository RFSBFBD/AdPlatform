/**
 * Where the owner console lives.
 *
 * The same sources build the production app and the staging preview, so the URL
 * cannot be written into the code: it is set at build time through the `define`
 * option in angular.json (production and staging each point at their own console).
 * Without a build-time value the production console is used, which keeps `ng serve`
 * and the admin build working.
 */
declare const QARRARAT_ADMIN_CONSOLE_URL: string | undefined;

export const DEFAULT_ADMIN_CONSOLE_URL = 'https://qarrarat-admin.pages.dev';

/**
 * The console URL for this build, or the fallback when the build set nothing.
 * A trailing slash is dropped so callers can append a path safely.
 */
export function resolveAdminConsoleUrl(configured?: unknown): string {
  const fromBuild = typeof QARRARAT_ADMIN_CONSOLE_URL === 'string' ? QARRARAT_ADMIN_CONSOLE_URL : '';
  const value = typeof configured === 'string' ? configured : fromBuild;
  const trimmed = value.trim();

  return (trimmed === '' ? DEFAULT_ADMIN_CONSOLE_URL : trimmed).replace(/\/+$/, '');
}

export const ADMIN_CONSOLE_URL = resolveAdminConsoleUrl();
