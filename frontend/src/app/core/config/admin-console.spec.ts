import { DEFAULT_ADMIN_CONSOLE_URL, resolveAdminConsoleUrl } from './admin-console';

describe('resolveAdminConsoleUrl', () => {
  it('falls back to the production console when the build set nothing', () => {
    expect(DEFAULT_ADMIN_CONSOLE_URL).toBe('https://qarrarat-admin.pages.dev');
    expect(resolveAdminConsoleUrl('')).toBe(DEFAULT_ADMIN_CONSOLE_URL);
    expect(resolveAdminConsoleUrl('   ')).toBe(DEFAULT_ADMIN_CONSOLE_URL);
  });

  it('keeps the console the build set and drops a trailing slash', () => {
    expect(resolveAdminConsoleUrl('https://staging.qarrarat-admin.pages.dev/')).toBe(
      'https://staging.qarrarat-admin.pages.dev'
    );
    expect(resolveAdminConsoleUrl('https://staging.qarrarat-admin.pages.dev')).toBe(
      'https://staging.qarrarat-admin.pages.dev'
    );
  });

  it('ignores a value that is not a URL string', () => {
    expect(resolveAdminConsoleUrl(42)).toBe(DEFAULT_ADMIN_CONSOLE_URL);
  });
});
