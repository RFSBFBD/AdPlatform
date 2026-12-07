import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BrandingComponent } from './branding.component';
import { AuthService } from '../../core/services/auth.service';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


describe('BrandingComponent', () => {
  it('loads the saved identity and saves changes for a manager', async () => {
    TestBed.configureTestingModule({ imports: [BrandingComponent], providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { hasPermission: () => true } }] });
    const f = TestBed.createComponent(BrandingComponent);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/agency-branding').flush({ data: { display_name: 'Nile Ads', logo_url: 'https://x.test/a.png', brand_color: '#112233', show_powered_by: false } });
    f.detectChanges();
    expect(f.componentInstance.name()).toBe('Nile Ads');
    expect(f.componentInstance.color()).toBe('#112233');
    await f.whenStable(); f.detectChanges();
    expect((f.nativeElement.querySelector('input[name=hex]') as HTMLInputElement).value).toBe('#112233');
    expect((f.nativeElement.querySelector('input[name=n]') as HTMLInputElement).value).toBe('Nile Ads');
    f.componentInstance.save();
    const req = http.expectOne('/api/v1/agency-branding');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ display_name: 'Nile Ads', logo_url: 'https://x.test/a.png', brand_color: '#112233', show_powered_by: false });
    req.flush({ success: true });
    expect(f.componentInstance.msg()).toBe('تم حفظ الهوية.');
  });

  it('locks the Powered by toggle on plans that cannot hide it', async () => {
    TestBed.configureTestingModule({ imports: [BrandingComponent], providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { hasPermission: () => true } }] });
    const f = TestBed.createComponent(BrandingComponent);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/agency-branding').flush({ data: { display_name: null, logo_url: null, brand_color: null, show_powered_by: true, can_hide_powered_by: false } });
    f.detectChanges(); await f.whenStable(); f.detectChanges();
    expect((f.nativeElement.querySelector('[data-test=powered-toggle]') as HTMLInputElement).disabled).toBe(true);
    expect(f.nativeElement.querySelector('[data-test=powered-locked]')).not.toBeNull();
  });
});
