import { TPipe } from '../../../core/i18n/t.pipe';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/**
 * Where an emailed verification link lands.
 *
 * Two shapes arrive here and they mean different things:
 *
 *  - With `mode=verifyEmail&oobCode=...`, the link was handed to the app
 *    (`handleCodeInApp`). The page takes the code and the API confirms it.
 *  - With no code at all, which is what Firebase's own action page sends: it
 *    confirms the address itself and then redirects to this continue URL. The
 *    address is already confirmed, so this is a success, never a broken link.
 *
 * Nothing is confirmed by opening a page, so a forwarded link cannot confirm
 * anyone else's address.
 */
@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [TPipe, CommonModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h2 class="title">{{ 'auth.verify_email' | t }}</h2>
        </div>

        @if (state() === 'working') {
          <p class="sub" role="status">{{ 'auth.verifying_your_email' | t }}</p>
        } @else if (state() === 'done') {
          <div class="alert-ok" role="status">{{ 'auth.email_confirmed' | t }}</div>
          <div class="auth-footer">
            <a routerLink="/login" class="link">{{ 'auth.go_to_sign_in' | t }}</a>
          </div>
        } @else if (state() === 'check_mail') {
          <p class="sub">{{ 'auth.verify_email_link_body' | t }}</p>
          <div class="auth-footer">
            <a routerLink="/login" class="link">{{ 'auth.go_to_sign_in' | t }}</a>
          </div>
        } @else {
          <div class="alert-error" role="alert">
            {{ (state() === 'expired' ? 'auth.verification_link_expired' : 'auth.verification_link_invalid') | t }}
          </div>
          <p class="sub">{{ 'auth.request_new_link_hint' | t }}</p>
          @if (resent()) {
            <div class="alert-ok" role="status">{{ 'auth.verification_link_resent' | t }}</div>
          }
          <input
            class="field"
            type="email"
            dir="ltr"
            [value]="email()"
            (input)="email.set($any($event.target).value)"
            [placeholder]="'auth.email' | t"
            [attr.aria-label]="'auth.email' | t"
          />
          <button type="button" class="btn" [disabled]="sending()" (click)="resend()">
            {{ (sending() ? 'auth.sending' : 'auth.request_new_link') | t }}
          </button>
          <div class="auth-footer">
            <a routerLink="/login" class="link">{{ 'auth.go_to_sign_in' | t }}</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .auth-wrapper { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1.5rem; background-color: var(--bg-app); }
    .auth-card { background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.5rem 2.25rem; width: 100%; max-width: 440px; box-shadow: var(--shadow-lg); }
    .auth-header { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.85rem; margin-bottom: 2rem; }
    .title { font-size: 1.5rem; font-weight: 700; color: var(--text-main); letter-spacing: -0.02em; }
    .sub { font-size: 0.9rem; color: var(--text-muted); text-align: center; }
    .alert-error { background-color: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .alert-ok { background-color: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .auth-footer { margin-top: 1.5rem; text-align: center; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
    .field { width: 100%; padding: 0.75rem 0.9rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background-color: var(--bg-app); color: var(--text-main); font-size: 0.9rem; margin-bottom: 0.75rem; }
    .btn { width: 100%; padding: 0.75rem 1rem; border: 0; border-radius: var(--radius-md); background-color: var(--accent, #4f46e5); color: #fff; font-size: 0.9rem; font-weight: 600; cursor: pointer; }
    .btn[disabled] { opacity: 0.6; cursor: default; }
  `]
})
export class VerifyEmailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly state = signal<'working' | 'done' | 'check_mail' | 'expired' | 'failed'>('working');
  readonly email = signal('');
  readonly sending = signal(false);
  readonly resent = signal(false);

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    const linkToken = params.get('t');

    // The emailed link carries a one-time token, so this page can finish the sign-up
    // in a browser that never signed in. Without one there is nothing to confirm here.
    if (linkToken) {
      this.completeFromLink(linkToken);
      return;
    }

    // A code for another action (password reset, address change) is somebody
    // else's action code and must not be spent here.
    if (mode !== null && mode !== 'verifyEmail') {
      this.state.set('failed');
      return;
    }

    // No code: Firebase's own action page already confirmed the address and
    // sent the visitor on to this page. Showing an error here would tell a user
    // with a confirmed mailbox that the link failed.
    if (!oobCode) {
      // Opened by hand, or a link from an older email: nothing was confirmed here,
      // so the page says what to do rather than silently sending them to sign in.
      this.state.set('check_mail');
      return;
    }

    this.auth.firebaseVerify(oobCode).subscribe({
      next: () => this.finish(),
      error: () => this.state.set('failed'),
    });
  }

  /** Spends the token from the emailed link and sends the person where the signup continues. */
  private completeFromLink(token: string): void {
    this.http
      .post<{ success: boolean; data?: { next?: string; email?: string; token?: string } }>('/api/v1/auth/verification/email/complete', { token })
      .subscribe({
        next: (res) => {
          const d = res?.data ?? {};
          // The link is proof of the mailbox, so the browser takes the session it was
          // given here; without it the details page has nothing to save with.
          if (d.token) { this.auth.startLinkSession(d.token, d.email || ''); }
          this.state.set('done');
          const target = d.next || '/pending';
          if (typeof window !== 'undefined') { setTimeout(() => this.router.navigateByUrl(target), 900); }
        },
        error: (err) => {
          this.state.set(err?.status === 410 ? 'expired' : 'failed');
        },
      });
  }

  /** Asks for a fresh link from a page with no session. */
  resend(): void {
    const address = (this.email() || '').trim();
    if (!address || this.sending()) return;

    this.sending.set(true);
    this.http.post('/api/v1/auth/verification/email/resend', { email: address }).subscribe({
      next: () => { this.sending.set(false); this.resent.set(true); },
      error: () => { this.sending.set(false); this.resent.set(true); },
    });
  }

  /**
   * A confirmed address is not the end of a signup: the person still has to finish their details or
   * wait for approval. Sending them to the sign-in page made them start over, so a half-finished
   * signup continues on its own page instead.
   */
  private finish(): void {
    this.state.set('done');

    const token = this.auth.readPendingToken() || this.auth.token();
    if (!token) {
      if (typeof window !== 'undefined') { setTimeout(() => this.router.navigateByUrl('/login'), 1200); }
      return;
    }

    // The account status endpoint also pulls the proven-address flag from Firebase, so asking it here
    // both records the verification and says where the signup should continue.
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    this.http.get<{ data?: { email_verified?: boolean; plan?: string | null; phone_verified?: boolean } }>(
      '/api/v1/auth/status', { headers },
    ).subscribe({
      next: (res) => {
        const d = res?.data ?? {};
        const needsDetails = !d.plan || !d.phone_verified;
        const target = needsDetails ? '/complete-profile' : '/pending';
        if (typeof window !== 'undefined') { setTimeout(() => this.router.navigateByUrl(target), 900); }
      },
      error: () => {
        if (typeof window !== 'undefined') { setTimeout(() => this.router.navigateByUrl('/pending'), 900); }
      },
    });
  }
}
