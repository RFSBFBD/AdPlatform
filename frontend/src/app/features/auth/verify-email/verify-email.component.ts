import { TPipe } from '../../../core/i18n/t.pipe';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/**
 * Where an emailed verification link lands.
 *
 * Firebase sends the message, but the visitor finishes here: the page takes the
 * oobCode out of the link and hands it to the API, which confirms the address with
 * Firebase and opens the account. Nothing is confirmed by opening a page, so the
 * link can be forwarded without confirming anyone else's address.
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
        } @else {
          <div class="alert-error" role="alert">{{ 'auth.verification_link_invalid' | t }}</div>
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
  `]
})
export class VerifyEmailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  readonly state = signal<'working' | 'done' | 'failed'>('working');

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');

    // Firebase appends mode=verifyEmail. Any other mode on this page is somebody
    // else's action code and must not be spent here.
    if (!oobCode || (mode !== null && mode !== 'verifyEmail')) {
      this.state.set('failed');
      return;
    }

    this.auth.firebaseVerify(oobCode).subscribe({
      next: () => this.state.set('done'),
      error: () => this.state.set('failed'),
    });
  }
}
