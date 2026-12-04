import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BrandingComponent } from './branding.component';
import { AuthService } from '../../core/services/auth.service';

describe('BrandingComponent', () => {
  it('loads the saved identity and saves changes for a manager', () => {
    TestBed.configureTestingModule({ imports: [BrandingComponent], providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { hasPermission: () => true } }] });
    const f = TestBed.createComponent(BrandingComponent);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/agency-branding').flush({ data: { display_name: 'Nile Ads', logo_url: 'https://x.test/a.png', brand_color: '#112233', show_powered_by: false } });
    f.detectChanges();
    expect(f.componentInstance.name).toBe('Nile Ads');
    f.componentInstance.save();
    const req = http.expectOne('/api/v1/agency-branding');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ display_name: 'Nile Ads', logo_url: 'https://x.test/a.png', brand_color: '#112233', show_powered_by: false });
    req.flush({ success: true });
    expect(f.componentInstance.msg()).toBe('تم حفظ الهوية.');
  });
});
