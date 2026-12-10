import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClientTesting } from '@angular/common/http/testing';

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

  it('reports: with no clients the page points at Clients instead of asking for a client', () => {
    TestBed.configureTestingModule({ providers: providers() });
    const f = TestBed.createComponent(ReportsComponent);
    f.detectChanges();
    TestBed.inject(ClientWorkspaceService).clients.set([]);
    f.detectChanges();

    const text = (f.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('مفيش عملاء لسه');
    expect(text).toContain('أضف عميل الأول');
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
