import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminAgenciesPage } from './admin-agencies.component';

const overview = {
  agencies: 1,
  suspended: 0,
  by_subscription_status: { trial: 1 },
  by_plan: { starter: 1 },
  connected_ad_accounts: 3,
  billing_connected: false,
  plans: { starter: { label_ar: 'ستارتر', label_en: 'Starter', max_ad_accounts: 10 } },
  statuses: ['trial', 'active'],
};

const agency = {
  id: 7,
  name: 'Nile Ads',
  email: 'n@x.com',
  role: 'Admin',
  account_status: 'active',
  created_at: null,
  ad_accounts: 3,
  subscription: {
    plan: 'starter',
    status: 'trial',
    trial_ends_at: null,
    current_period_end: null,
    notes: null,
    whatsapp: null,
    max_ad_accounts: 10,
    over_limit: false,
    credits: { allowance: 20, used: 5, balance: 15, unlimited: false },
  },
};

describe('AdminAgenciesPage', () => {
  beforeEach(() => {
    localStorage.setItem('q-lang', 'en');
    TestBed.configureTestingModule({ imports: [AdminAgenciesPage], providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => localStorage.removeItem('q-lang'));

  it('lists an agency and sends a plan change to the server', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminAgenciesPage);
    f.detectChanges();

    http.expectOne('/api/v1/platform/overview').flush({ data: overview });
    http.expectOne((r) => r.url === '/api/v1/platform/agencies').flush({ data: [agency] });
    f.detectChanges();

    expect(f.nativeElement.textContent).toContain('Nile Ads');
    expect(f.nativeElement.textContent).toContain('Used 5');

    f.componentInstance.save(agency as never, 'starter', 'active');
    const req = http.expectOne('/api/v1/platform/agencies/7/subscription');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ plan: 'starter', status: 'active' });
    req.flush({ data: { ...agency, subscription: { ...agency.subscription, status: 'active' } } });
    http.match(() => true).forEach((r) => r.flush({ data: overview }));
  });
});
