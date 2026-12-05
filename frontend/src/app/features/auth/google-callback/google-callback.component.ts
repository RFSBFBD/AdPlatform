import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/** Landing spot for the Google OAuth callback: exchanges the one-time code for a session. */
@Component({
  selector: 'app-google-callback',
  standalone: true,
  imports: [TPipe, CommonModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          @if (working()) {
            <h2 class="title">{{ 'auth.signing_you_in_with_google' | t }}</h2>
            <p class="subtitle">{{ 'auth.one_moment' | t }}</p>
          } @else {
            <h2 class="title">{{ 'auth.google_sign_in_did_not' | t }}</h2>
            <p class="subtitle">{{ errorText() }}</p>
            <div class="auth-footer"><a routerLink="/login" class="link">{{ 'auth.back_to_sign_in' | t }}</a></div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .auth-wrapper { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1.5rem; background-color: var(--bg-app); }
    .auth-card { background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.5rem 2.25rem; width: 100%; max-width: 440px; box-shadow: var(--shadow-lg); }
    .auth-header { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.85rem; }
    .title { font-size: 1.25rem; font-weight: 700; color: var(--text-main); }
    .subtitle { font-size: 0.875rem; color: var(--text-muted); }
    .auth-footer { margin-top: 1.5rem; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
  `]
})
export class GoogleCallbackComponent implements OnInit {
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly working = signal(true);
  readonly errorText = signal('');

  ngOnInit(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    const error = this.route.snapshot.queryParamMap.get('google_error');
    if (!code) {
      this.working.set(false);
      this.errorText.set(
        error === 'bad_state' ? this.i18n.t('auth.the_sign_in_session_expired') :
        error === 'not_configured' ? this.i18n.t('auth.google_sign_in_is_not') :
        error === 'google_failed' ? this.i18n.t('auth.google_did_not_confirm_your') :
        this.i18n.t('auth.no_sign_in_code_was')
      );
      return;
    }
    this.authService.completeGoogleSignIn(code).subscribe({
      next: (res) => {
        if (!res.profileComplete) {
          this.authService.applySession(res.user, res.token);
          this.router.navigate(['/complete-profile']);
          return;
        }
        if (res.user.status === 'active') {
          this.authService.applySession(res.user, res.token);
          this.router.navigate(['/dashboard']);
          return;
        }
        // Approved? No. The token is kept only for the status page.
        this.authService.setPendingToken(res.token);
        this.router.navigate(['/pending']);
      },
      error: () => {
        this.working.set(false);
        this.errorText.set(this.i18n.t('auth.the_sign_in_code_expired'));
      }
    });
  }
}
