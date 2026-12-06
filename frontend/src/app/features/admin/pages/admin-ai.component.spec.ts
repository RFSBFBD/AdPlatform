import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminAiPage } from './admin-ai.component';

const platform = [
  {
    id: 1, scope: 'platform' as const, provider: 'gemini', model: 'gemini-flash-lite-latest', base_url: null,
    is_active: true, is_configured: true, api_key_masked: '••••abcd', monthly_token_limit: null, current_month_tokens: 0,
  },
];

const customer = [
  {
    id: 2, scope: 'customer' as const, provider: 'openai', model: 'gpt-4o-mini', base_url: null,
    is_active: true, is_configured: true, api_key_masked: '••••wxyz', monthly_token_limit: 100000,
    current_month_tokens: 1234, user_id: 7, agency: 'Nile Ads', email: 'n@x.com',
  },
];

const usage = {
  period: '2026-12',
  resets_at: '2027-01-01T00:00:00+00:00',
  by_plan: [{ plan: 'pro', customers: 1, credits_used: 3, tokens_this_month: 1234 }],
  by_customer: [
    {
      id: 7, name: 'Nile Ads', email: 'n@x.com', plan: 'pro', status: 'active', credits_used: 3,
      credits_allowance: 1500, credits_balance: 1497, unlimited: false, tokens_this_month: 1234, providers: ['openai'],
    },
  ],
  totals: { customers: 1, credits_used: 3, tokens_this_month: 1234 },
  note: 'Read-only.',
};

describe('AdminAiPage', () => {
  beforeEach(() => {
    localStorage.setItem('q-lang', 'en');
    TestBed.configureTestingModule({ imports: [AdminAiPage], providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => localStorage.removeItem('q-lang'));

  it('shows both scopes, saves a platform provider and reports real usage', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(AdminAiPage);
    f.detectChanges();

    http.expectOne('/api/v1/platform/ai/configs').flush({ data: { platform, customer } });
    http.expectOne('/api/v1/platform/ai/usage').flush({ data: usage });
    f.detectChanges();

    expect(f.nativeElement.textContent).toContain('gemini-flash-lite-latest');
    expect(f.nativeElement.textContent).toContain('Platform models');

    const c = f.componentInstance;
    // The provider field is a selector of the four the gateway supports; anything else is "custom".
    c.form.provider = 'custom';
    c.form.model = 'llama-3.3-70b-versatile';
    c.form.api_key = 'sk-x';
    c.form.base_url = 'https://api.groq.com/openai/v1';
    c.save();

    const req = http.expectOne('/api/v1/platform/ai/configs/custom');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.api_key).toBe('sk-x');
    expect(req.request.body.model).toBe('llama-3.3-70b-versatile');
    expect(req.request.body.base_url).toBe('https://api.groq.com/openai/v1');
    req.flush({ config: { ...platform[0], id: 3, provider: 'custom', model: 'llama-3.3-70b-versatile' } });

    http.expectOne('/api/v1/platform/ai/configs').flush({ data: { platform, customer } });
    http.expectOne('/api/v1/platform/ai/usage').flush({ data: usage });
    f.detectChanges();

    // The customer scope is read-only and names the agency, not just the key.
    c.tab.set('customer');
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Nile Ads');
    expect(f.nativeElement.textContent).toContain('100000');

    // Usage comes from the server as it is: credits used and the remaining balance.
    c.tab.set('usage');
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('1497');
    expect(f.nativeElement.textContent).toContain('1234');
  });
});
