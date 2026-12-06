import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminComponent } from './admin.component';
import { provideRouter } from '@angular/router';

const overview = {
  agencies: 2, suspended: 0, by_subscription_status: { none: 1, trial: 1, active: 0 },
  by_plan: { starter: 1 }, connected_ad_accounts: 3, billing_connected: false,
  plans: { starter: { label: 'Starter', max_ad_accounts: 10 } }, statuses: ['trial', 'active']
};
const agency = {
  id: 7, name: 'Nile Ads', email: 'n@x.com', role: 'Admin', account_status: 'active', created_at: null, ad_accounts: 3,
  subscription: { plan: 'starter', status: 'trial', trial_ends_at: null, current_period_end: null, notes: null, max_ad_accounts: 10, over_limit: false }
};

describe('AdminComponent', () => {
  beforeEach(() => {
    // jsdom has no matchMedia: reduced motion path avoids running tweens in tests
    (globalThis as any).matchMedia = () => ({ matches: true });
    TestBed.configureTestingModule({ imports: [AdminComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  });

  it('lists agencies and sends plan changes to the server', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminComponent);
    f.detectChanges();
    http.expectOne('/api/v1/platform/overview').flush({ data: overview });
    http.expectOne((r) => r.url === '/api/v1/platform/agencies').flush({ data: [agency] });
    http.expectOne((r) => r.url === '/api/v1/platform/site-analytics').flush({ data: {
      days: 30, visitors: 4, page_views: 5, scroll_reach: {}, clicks: { signin_hero: { clicks: 2, visitors: 2 } },
      funnel: [{ step: 'Visited the page', visitors: 4 }, { step: 'Clicked Sign in', visitors: 2 }], note: 'n', tracking_enabled: false, retention_days: 365
    } });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Nile Ads');
    expect(f.nativeElement.textContent).toContain('Clicked Sign in');
    expect(f.nativeElement.textContent).toContain('(50%)');
    expect(f.nativeElement.textContent).toContain('Tracking is switched OFF');

    f.componentInstance.save(agency as any, 'starter', 'active');
    const req = http.expectOne('/api/v1/platform/agencies/7/subscription');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ plan: 'starter', status: 'active' });
    req.flush({ data: { ...agency, subscription: { ...agency.subscription, status: 'active' } } });
    http.expectOne('/api/v1/platform/overview').flush({ data: overview });
  });
});
