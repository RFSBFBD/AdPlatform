import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminComponent } from './admin.component';

const overview = {
  agencies: 3,
  suspended: 1,
  by_subscription_status: { none: 1, trial: 1, active: 0, pending: 1 },
  by_plan: { starter: 1 },
  connected_ad_accounts: 5,
  billing_connected: false,
  plans: { starter: { label_ar: 'ستارتر', label_en: 'Starter', max_ad_accounts: 10 } },
  statuses: ['trial', 'active', 'pending'],
};

const site = {
  days: 30,
  visitors: 4,
  page_views: 5,
  scroll_reach: { '25': 4, '50': 2 },
  clicks: { signin_hero: { clicks: 2, visitors: 2 } },
  funnel: [
    { step: 'Visited the page', visitors: 4 },
    { step: 'Clicked Sign in', visitors: 2 },
    { step: 'Signed up', visitors: 1 },
  ],
  note: 'counted visitors only',
  tracking_enabled: true,
  retention_days: 365,
};

/** Every request the shell and the first page fire, answered by URL. */
function flushAll(http: HttpTestingController): void {
  http.match((r) => r.url.endsWith('/platform/overview')).forEach((r) => r.flush({ data: overview }));
  http.match((r) => r.url.endsWith('/platform/inbox')).forEach((r) => r.flush({ success: true, data: [], new_count: 2 }));
  http
    .match((r) => r.url.endsWith('/platform/trial-claims'))
    .forEach((r) => r.flush({ success: true, data: { claims: [], counts: { rejected: 1, granted: 0 }, trial_days: 14 } }));
  http.match((r) => r.url.endsWith('/platform/site-analytics')).forEach((r) => r.flush({ data: site }));
  http.match((r) => r.url.endsWith('/platform/agencies')).forEach((r) => r.flush({ data: [] }));
}

describe('AdminComponent', () => {
  beforeEach(() => {
    localStorage.setItem('q-lang', 'en');
    TestBed.configureTestingModule({ imports: [AdminComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => localStorage.removeItem('q-lang'));

  it('opens on the overview with the platform numbers and the open items', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminComponent);
    f.detectChanges();
    flushAll(http);
    f.detectChanges();

    const text: string = f.nativeElement.textContent;
    expect(text).toContain('Overview');
    expect(text).toContain('Needs your attention');
    expect(text).toContain('Agencies');
    expect(text).toContain('Visited the page');
    // three open items: one pending signup, one refused trial, two new messages
    expect(text).toContain('4 open');
  });

  it('switches to the analytics page and asks for the site numbers', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminComponent);
    f.detectChanges();
    flushAll(http);
    f.detectChanges();

    const nav: HTMLButtonElement[] = Array.from(f.nativeElement.querySelectorAll('.nav-i'));
    const analytics = nav.find((b) => (b.textContent ?? '').includes('Analytics'));
    expect(analytics).toBeTruthy();
    analytics!.click();
    f.detectChanges();

    http.match((r) => r.url.endsWith('/platform/site-analytics')).forEach((r) => r.flush({ data: site }));
    f.detectChanges();

    expect(f.nativeElement.querySelector('app-admin-analytics')).toBeTruthy();
    expect(f.nativeElement.textContent).toContain('Visitor funnel');
    expect(http.match((r) => r.url.endsWith('/platform/site-analytics')).length).toBe(0);
  });
});
