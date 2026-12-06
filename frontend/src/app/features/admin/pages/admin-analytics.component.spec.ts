import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminAnalyticsPage } from './admin-analytics.component';

const site = {
  days: 30,
  visitors: 4,
  page_views: 5,
  scroll_reach: { '25': 4, '50': 2 },
  clicks: { signin_hero: { clicks: 2, visitors: 2 } },
  funnel: [
    { step: 'Visited the page', visitors: 4 },
    { step: 'Clicked Sign in', visitors: 2 },
  ],
  note: 'counted visitors only',
  tracking_enabled: false,
  retention_days: 365,
};

describe('AdminAnalyticsPage', () => {
  beforeEach(() => {
    localStorage.setItem('q-lang', 'en');
    TestBed.configureTestingModule({ imports: [AdminAnalyticsPage], providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => localStorage.removeItem('q-lang'));

  it('shows the real numbers and says when tracking is off', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminAnalyticsPage);
    f.detectChanges();

    http.expectOne((r) => r.url === '/api/v1/platform/site-analytics').flush({ data: site });
    f.detectChanges();

    const text: string = f.nativeElement.textContent;
    expect(text).toContain('Tracking off');
    expect(text).toContain('Visited the page');
    expect(text).toContain('50%');
    expect(text).toContain('Sign in (hero)');
    expect(text).toContain('pseudonymous browser ids');
  });

  it('asks again for the chosen period', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminAnalyticsPage);
    f.detectChanges();
    http.expectOne((r) => r.url === '/api/v1/platform/site-analytics').flush({ data: site });

    f.componentInstance.setDays(7);
    const req = http.expectOne((r) => r.url === '/api/v1/platform/site-analytics');
    expect(req.request.params.get('days')).toBe('7');
    req.flush({ data: { ...site, days: 7 } });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('In the last 7 days');
  });
});
