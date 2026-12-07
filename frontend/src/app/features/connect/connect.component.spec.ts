import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { ConnectComponent } from './connect.component';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


describe('ConnectComponent', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConnectComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'tok' } } } }],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  it('shows the Arabic steps for a valid link and no password field', () => {
    const f = TestBed.createComponent(ConnectComponent);
    f.detectChanges();
    http.expectOne('/api/v1/connect/tok').flush({ data: { client: 'Acme', agency: 'Agency X', expires_at: '2026-12-11T00:00:00Z', connect_available: false } });
    f.detectChanges();
    const t = f.nativeElement.textContent;
    expect(t).toContain('ربط حساباتك الإعلانية');
    expect(f.nativeElement.querySelector('input[type=password]')).toBeNull();
  });

  it('says the link expired on 410', () => {
    const f = TestBed.createComponent(ConnectComponent);
    f.detectChanges();
    http.expectOne('/api/v1/connect/tok').flush({ state: 'expired' }, { status: 410, statusText: 'Gone' });
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-test=expired]')).not.toBeNull();
  });
});
