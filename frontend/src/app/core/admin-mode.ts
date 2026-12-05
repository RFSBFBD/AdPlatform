/**
 * The admin console can run as its own application: a separate build (`main.admin.ts`)
 * or the same build served on an `admin.*` host. In that mode only the sign-in screen
 * and the platform admin page are mounted; the landing page, the plans and every
 * customer page are absent, and unknown URLs fall back to /admin.
 */
export function isAdminApp(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { __QARRARAT_ADMIN__?: boolean; location?: Location };
  if (w.__QARRARAT_ADMIN__ === true) return true;
  const host = (w.location?.hostname ?? '').toLowerCase();
  return host === 'admin' || host.startsWith('admin.') || host.startsWith('admin-');
}
