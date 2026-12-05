import { HttpInterceptorFn } from '@angular/common/http';

/**
 * The API now runs on its own host (Render), not behind the Vercel deployment.
 * `public/app-config.json` carries that base URL at runtime, so the same build
 * works for the customer site and the standalone admin console. An empty or
 * missing value keeps the old same-origin behaviour.
 */
let apiBase = '';

export function setApiBase(base: string | null | undefined): void {
  apiBase = (base ?? '').trim().replace(/\/+$/, '');
}

export function apiUrl(url: string): string {
  return apiBase && url.startsWith('/api/') ? apiBase + url : url;
}

export async function loadApiBase(): Promise<void> {
  try {
    const res = await fetch('/app-config.json', { cache: 'no-store' });
    if (!res.ok) return;
    const json = await res.json();
    if (json && typeof json.apiBase === 'string') setApiBase(json.apiBase);
  } catch {
    // Keep same-origin paths when the config file is missing.
  }
}

export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  const url = apiUrl(req.url);
  return next(url === req.url ? req : req.clone({ url }));
};
