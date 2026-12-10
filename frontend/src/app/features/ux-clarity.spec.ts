import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { DashboardFeatureComponent } from './dashboard/dashboard.component';
import { CampaignsFeatureComponent } from './campaigns/campaigns.component';
import { ReportsComponent } from './reports/reports.component';
import { ApprovalsComponent } from './approvals/approvals.component';
import { ClientWorkspaceService } from '../core/services/client-workspace.service';
import { AuthService } from '../core/services/auth.service';

// These screens are Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });

const providers = () => [provideHttpClient(), provideHttpClientTesting(), provideRouter([])];

/**
 * Every gap fixed here was the same shape: a screen that told the customer
 * nothing, or told them to go somewhere without a way to get there.
 */
describe('clarity gaps: an empty screen must carry the next step', () => {
  it('dashboard: a first run shows the connect action, not five zero cards', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const f = TestBed.createComponent(DashboardFeatureComponent);
    const c = f.componentInstance;
    f.detectChanges(); // ngOnInit kicks off its own loading state
    c.isLoading.set(false);
    c.summary.set({ spend: 0 } as any);
    c.platforms.set([]);

    expect(c.noData()).toBe(true);
    f.detectChanges();

    const el: HTMLElement = f.nativeElement;
    expect(el.querySelectorAll('app-stat-card').length).toBe(0);
    const labels = [...el.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    expect(labels).toContain('اربط حساباً إعلانياً');
  });

  it('dashboard: data present is not a first run', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const c = TestBed.createComponent(DashboardFeatureComponent).componentInstance;
    c.isLoading.set(false);
    c.summary.set({ spend: 12 } as any);
    expect(c.noData()).toBe(false);
  });

  it('campaigns: the empty list sends you to Integrations', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const f = TestBed.createComponent(CampaignsFeatureComponent);
    f.detectChanges();
    f.componentInstance.isLoading.set(false);
    f.detectChanges();

    const el: HTMLElement = f.nativeElement;
    const action = [...el.querySelectorAll('button')].find((b) => (b.textContent || '').includes('اربط حساباً إعلانياً'));
    expect(action).toBeTruthy();

    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    f.componentInstance.goToIntegrations();
    expect(nav).toHaveBeenCalledWith(['/accounts']);
  });

  it('reports: no clients and no accounts points at connecting an account, not at Clients', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const f = TestBed.createComponent(ReportsComponent);
    f.detectChanges();
    TestBed.inject(ClientWorkspaceService).clients.set([]);
    f.detectChanges();

    const text = (f.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('مفيش حسابات إعلانية متصلة');
    expect(text).toContain('اربط حساباً إعلانياً');
  });

  it('reports: the owner without clients gets the all-accounts report', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(ReportsComponent);
    f.detectChanges();
    http.expectOne('/api/v1/clients').flush({ success: true, data: { clients: [], unassigned_accounts: 2 } });
    f.detectChanges(); // the effect now sees "ready, no clients"

    const req = http.expectOne((r) => r.url.startsWith('/api/v1/reports/portfolio'));
    expect(req.request.url).toContain('days=30');
    req.flush({
      data: {
        scope: 'portfolio', client: { name: 'Owner' }, connected_accounts: 2, days: 30,
        start_date: '2026-11-10', end_date: '2026-12-10', budget: null, note: 'recorded figures only',
        platforms: [{ provider: 'meta', status: 'data_available', days_with_data: 4, first_date: '2026-12-01', last_date: '2026-12-04', totals_status: 'available', gaps: [], totals_by_currency: { USD: { spend: 120, impressions: 1000, clicks: 20, conversions: 2, conversion_value: 300 } } }],
      },
    });
    f.detectChanges();

    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('[data-test="page-title"]')!.textContent).toContain('تقرير كل الحسابات المتصلة');
    expect(el.querySelectorAll('[data-test="title"]').length).toBe(0); // one heading, not the same line twice
    expect(el.querySelector('[data-test="budget"]')).toBeNull(); // a budget rule belongs to a client
    expect(el.querySelectorAll('table').length).toBeGreaterThan(0); // recorded figures render
    expect(el.textContent).toContain('ميتا');
  });

  it('approvals: a disabled Add draft says what it is waiting for', () => {
    TestBed.configureTestingModule({
      providers: [...providers(), { provide: AuthService, useValue: { hasPermission: () => true, currentUser: () => null } }],
    });
    const f = TestBed.createComponent(ApprovalsComponent);
    TestBed.inject(ClientWorkspaceService).clients.set([{ id: 1, name: 'Client A' } as any]);
    f.detectChanges();

    const text = (f.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('الزر بيتفعّل لما تختار عميل وتكتب عنوان');
  });
});
