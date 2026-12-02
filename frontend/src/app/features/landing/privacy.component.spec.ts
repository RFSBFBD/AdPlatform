import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrivacyComponent } from './privacy.component';

describe('PrivacyComponent', () => {
  it('says tracking is off and offers no consent controls when the server flag is off', async () => {
    localStorage.clear();
    (globalThis as any).fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { tracking_enabled: false, retention_days: 365 } }) });
    TestBed.configureTestingModule({ imports: [PrivacyComponent], providers: [provideRouter([])] });
    const f = TestBed.createComponent(PrivacyComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const text = f.nativeElement.textContent;
    expect(text).toContain('Statistics are switched off');
    expect(f.nativeElement.querySelectorAll('button.btn').length).toBe(0);
  });

  it('when on, shows retention and pseudonymous wording, and withdraw sets the choice to no', async () => {
    localStorage.clear();
    (globalThis as any).fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { tracking_enabled: true, retention_days: 365 } }) });
    TestBed.configureTestingModule({ imports: [PrivacyComponent], providers: [provideRouter([])] });
    const f = TestBed.createComponent(PrivacyComponent);
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    const text = f.nativeElement.textContent;
    expect(text).toContain('365 days');
    expect(text).toContain('pseudonymous');
    expect(text).not.toMatch(/no personal data|anonymous/i);
    f.componentInstance.withdraw();
    f.detectChanges();
    expect(f.componentInstance.choice()).toBe('no');
  });
});
