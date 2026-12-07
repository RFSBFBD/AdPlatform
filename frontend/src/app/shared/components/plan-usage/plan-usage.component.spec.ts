import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlanUsageComponent } from './plan-usage.component';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


const usage = (balance: number) => ({
  data: {
    plan: 'starter', label: 'Starter', status: 'active', billing_interval: 'yearly', price_egp: 9000, annual_months: 10, extra_workspace_price_egp: 150, unlimited_owner: false,
    workspaces: { used: 3, limit: 3, extra: 0 }, platforms: { used: 2, limit: 3, connected: ['meta', 'google'] },
    seats: { limit: 2, enforced: false },
    ai_credits: { period: '2026-12', resets_at: '2027-01-01T00:00:00Z', unlimited: false, allowance: 100, adjustments: 0, used: 100 - balance, balance },
  },
});

describe('PlanUsageComponent', () => {
  function setup(section: 'credits' | 'limits') {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const f = TestBed.createComponent(PlanUsageComponent);
    f.componentInstance.section = section;
    f.detectChanges();
    return { f, http: TestBed.inject(HttpTestingController) };
  }

  it('shows credits balance, yearly price and history', () => {
    const { f, http } = setup('credits');
    http.expectOne('/api/v1/billing/usage').flush(usage(40));
    http.expectOne('/api/v1/billing/credit-history?per_page=25').flush({ data: [{ id: 1, period: '2026-12', kind: 'debit', delta: -1, action: 'evidence_claims', note: null, created_at: '2026-12-04T10:00:00Z' }] });
    f.detectChanges();
    const t = f.nativeElement.textContent;
    expect(t).toContain('40');
    expect(t).toContain('9,000 EGP في السنة');
    expect(t).toContain('evidence_claims');
    expect(f.nativeElement.querySelector('.err')).toBeNull();
  });

  it('warns that AI is paused when the balance is zero', () => {
    const { f, http } = setup('credits');
    http.expectOne('/api/v1/billing/usage').flush(usage(0));
    http.expectOne('/api/v1/billing/credit-history?per_page=25').flush({ data: [] });
    f.detectChanges();
    expect(f.nativeElement.querySelector('.err').textContent).toContain('انتهى رصيد');
  });

  it('shows workspace limit reached with the add-on price and says seats are not available', () => {
    const { f, http } = setup('limits');
    http.expectOne('/api/v1/billing/usage').flush(usage(10));
    f.detectChanges();
    const t = f.nativeElement.textContent;
    expect(t).toContain('3 / 3');
    expect(t).toContain('150 EGP');
    expect(t).toContain('الدعوات المفتوحة');
  });
});
