import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, map, catchError, throwError } from 'rxjs';
import { ALLOW_PREVIEW_SESSION, PREVIEW_TOKEN_PREFIX } from '../config/runtime';

export interface UserProfile {
  id: number;
  uuid: string;
  name: string;
  email: string;
  status: string;
  roles: string[];
  permissions: string[];
  is_platform_admin?: boolean;
  is_team_member?: boolean;
  agency_name?: string;
}

export interface LoginResponse {
  success: boolean;
  data: {
    user: UserProfile;
    token: string;
    token_type: string;
  };
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly tokenKey = 'ad_platform_auth_token';
  private readonly userKey = 'ad_platform_auth_user';
  private readonly pendingTokenKey = 'ad_platform_pending_token';
  private readonly profileGapKey = 'ad_platform_profile_gaps';

  readonly currentUser = signal<UserProfile | null>(this.loadStoredUser());
  readonly token = signal<string | null>(this.loadStoredToken());
  readonly isAuthenticated = computed(() => !!this.token() && !!this.currentUser());

  login(credentials: { email: string; password: string }): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/v1/auth/login', credentials).pipe(
      tap((res) => {
        if (res?.success && res.data?.token && !res.data.token.startsWith(PREVIEW_TOKEN_PREFIX)) {
          this.setSession(res.data.user, res.data.token);
        }
      }),
      map((res) => {
        if (!this.isAuthenticated()) {
          // e.g. an HTML page served instead of the API: not a real login.
          throw { status: 0 };
        }
        return res;
      }),
      catchError((err) => throwError(() => this.toLoginError(err, credentials.email)))
    );
  }

  /** True only when the current session is a demo preview, not a backend-issued session. */
  readonly isPreviewSession = computed(() => (this.token() ?? '').startsWith(PREVIEW_TOKEN_PREFIX));

  /** Fetches the Google consent URL; the browser then navigates to it. */
  googleConsentUrl(): Observable<string> {
    return this.http
      .get<{ success: boolean; data: { url: string } }>('/api/v1/auth/google/redirect')
      .pipe(map((res) => res.data.url));
  }

  forgotPassword(email: string): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>('/api/v1/auth/forgot-password', { email });
  }

  resetPassword(payload: { email: string; token: string; password: string; password_confirmation: string }): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>('/api/v1/auth/reset-password', payload);
  }

  /**
   * Firebase reset: the emailed link carries an oobCode and no email, and the API
   * sets the Firebase password and the Laravel one from the same input.
   */
  firebaseReset(payload: { oobCode: string; password: string; password_confirmation: string }): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>('/api/v1/auth/firebase/reset', payload);
  }

  /**
   * Confirms an address from the oobCode in the emailed verification link. The API
   * finishes it with Firebase, so the link never has to be opened on Firebase's own
   * page: the visitor lands on this site and stays here.
   */
  firebaseVerify(oobCode: string): Observable<{ success: boolean; message?: string }> {
    return this.http.post<{ success: boolean; message?: string }>('/api/v1/auth/firebase/verify', { oobCode });
  }

  /**
   * Exchanges the one-time code from the Google callback for a session token.
   * The caller decides what to do with it: an approved account goes straight to
   * the dashboard, a new one finishes its details, a pending one waits.
   */
  completeGoogleSignIn(code: string): Observable<{ user: UserProfile; token: string; profileComplete: boolean; missing: string[] }> {
    return this.http
      .post<{ success: boolean; data: { user: UserProfile; token: string; profile_complete: boolean; missing?: string[] } }>(
        '/api/v1/auth/google/exchange',
        { code }
      )
      .pipe(
        map((res) => {
          const missing = res.data.missing ?? [];
          this.setProfileGaps(missing);
          return {
            user: res.data.user,
            token: res.data.token,
            profileComplete: !!res.data.profile_complete,
            missing,
          };
        })
      );
  }

  /** Which details the complete-profile step still has to collect. */
  setProfileGaps(gaps: string[]): void {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(this.profileGapKey, JSON.stringify(gaps));
  }

  getProfileGaps(): string[] {
    if (typeof sessionStorage === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem(this.profileGapKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((g) => String(g)) : [];
    } catch {
      return [];
    }
  }

  /** Stores a session that came from an exchange, so a page can decide the route before committing to it. */
  applySession(user: UserProfile, token: string): void {
    this.setSession(user, token);
  }

  completeProfile(payload: { name?: string; whatsapp?: string; plan?: string; discount_code?: string }): Observable<{
    success: boolean;
    data?: { email_verified: boolean; email_verification: { delivery: string; provider?: string | null; mode?: 'link' | 'code' | null; test_code?: string | null; resend_in?: number; error?: string | null } | null };
  }> {
    return this.http.post<{
      success: boolean;
      data?: { email_verified: boolean; email_verification: { delivery: string; provider?: string | null; mode?: 'link' | 'code' | null; test_code?: string | null; resend_in?: number; error?: string | null } | null };
    }>('/api/v1/auth/complete-profile', payload);
  }

  /**
   * Starts a session from an emailed verification link. The link proved the mailbox
   * and named the account, so the browser can hold the same limited token a pending
   * sign-in would get: enough to finish the details, nothing more.
   */
  startLinkSession(token: string, email: string): void {
    const user: UserProfile = {
      id: 0,
      uuid: '',
      name: '',
      email,
      status: 'pending',
      roles: [],
      permissions: [],
    };

    this.setSession(user, token);
    this.setPendingToken(token);
  }

  /** A limited token for an account that is still pending: enough to read its status, nothing else. */
  setPendingToken(token: string): void {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(this.pendingTokenKey, token);
  }

  readPendingToken(): string | null {
    if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(this.pendingTokenKey);
    return null;
  }

  clearPendingToken(): void {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(this.pendingTokenKey);
  }

  /** Starts an explicit, clearly labelled demo session. Disabled unless ALLOW_PREVIEW_SESSION is true. */
  startPreviewSession(): boolean {
    if (!ALLOW_PREVIEW_SESSION) {
      return false;
    }
    const previewUser: UserProfile = {
      id: 0,
      uuid: 'preview',
      name: 'Preview (not signed in)',
      email: 'preview@local',
      status: 'preview',
      roles: ['Preview'],
      permissions: ['view-analytics'],
    };
    this.setSession(previewUser, PREVIEW_TOKEN_PREFIX + Math.random().toString(36).substring(2));
    return true;
  }

  /** Turns transport/backend failures into an honest error, never a fake session. */
  toLoginError(err: any, _email?: string): { status: number; error: { error: { code?: string; message: string } }; data?: { status_token?: string } } {
    const status: number = err?.status ?? 0;
    const apiMessage = err?.error?.error?.message;
    let message: string;
    if (apiMessage) {
      message = apiMessage;
    } else if (status === 401 || status === 422) {
      message = 'Login failed. Please check your credentials.';
    } else if (status === 429) {
      message = 'Too many attempts. Try again later.';
    } else {
      message = 'The authentication service is unavailable (the API did not respond correctly). You are not signed in.';
    }
    return { status, error: { error: { code: err?.error?.error?.code, message } }, data: err?.error?.data };
  }

  logout(): void {
    if (this.token()) {
      this.http.post('/api/v1/auth/logout', {}).subscribe({
        complete: () => this.clearSession(),
        error: () => this.clearSession(),
      });
    } else {
      this.clearSession();
    }
  }

  hasRole(role: string): boolean {
    const user = this.currentUser();
    return user ? user.roles.includes(role) : false;
  }

  /** True only for the SaaS operator; the server enforces it again on every admin call. */
  isPlatformAdmin(): boolean {
    return !!this.currentUser()?.is_platform_admin;
  }

  /** A person invited into someone else's agency: no team management, no workspace creation. */
  isTeamMember(): boolean {
    return !!this.currentUser()?.is_team_member;
  }

  hasPermission(permission: string): boolean {
    const user = this.currentUser();
    if (!user) return false;
    if (user.roles.includes('Owner')) return true; // Owner has all permissions
    return user.permissions.includes(permission);
  }

  /** Re-reads the profile (roles, permissions, platform-admin flag) so an older stored session picks up new fields. */
  refreshProfile(): void {
    if (!this.isAuthenticated() || this.isPreviewSession()) return;
    this.http.get<{ success: boolean; data: UserProfile }>('/api/v1/auth/me').subscribe({
      next: (res) => {
        const token = this.token();
        if (res?.success && res.data && token) this.setSession({ ...this.currentUser()!, ...res.data }, token);
      },
      error: () => undefined
    });
  }

  private setSession(user: UserProfile, token: string): void {
    this.currentUser.set(user);
    this.token.set(token);
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.userKey, JSON.stringify(user));
  }

  private clearSession(): void {
    this.currentUser.set(null);
    this.token.set(null);
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    this.router.navigate(['/login']);
  }

  private loadStoredToken(): string | null {
    if (typeof localStorage !== 'undefined') {
      const t = localStorage.getItem(this.tokenKey);
      if (t && t.startsWith(PREVIEW_TOKEN_PREFIX) && !ALLOW_PREVIEW_SESSION) {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.userKey);
        return null;
      }
      return t;
    }
    return null;
  }

  private loadStoredUser(): UserProfile | null {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(this.tokenKey)) {
      const stored = localStorage.getItem(this.userKey);
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          return null;
        }
      }
    }
    return null;
  }
}
