import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

describe('AuthService.refreshProfile', () => {
  it('adds the platform-admin flag to an older stored session', () => {
    localStorage.setItem('ad_platform_auth_token', 'real-token');
    localStorage.setItem('ad_platform_auth_user', JSON.stringify({ id: 1, uuid: 'u', name: 'O', email: 'o@x.com', status: 'active', roles: ['Owner'], permissions: [] }));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const auth = TestBed.inject(AuthService);
    expect(auth.isPlatformAdmin()).toBe(false);
    auth.refreshProfile();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/auth/me').flush({
      success: true, data: { id: 1, uuid: 'u', name: 'O', email: 'o@x.com', status: 'active', roles: ['Owner'], permissions: [], is_platform_admin: true }
    });
    expect(auth.isPlatformAdmin()).toBe(true);
    localStorage.clear();
  });
});
