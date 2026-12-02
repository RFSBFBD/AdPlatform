import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/** Landing spot for the Google OAuth callback: exchanges the one-time code for a session. */
@Component({
  selector: 'app-google-callback',
  standalone: true,
  imports: [CommonModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          @if (working()) {
            <h2 class="title">Signing you in with Google…</h2>
            <p class="subtitle">One moment.</p>
          } @else {
            <h2 class="title">Google sign-in did not complete</h2>
            <p class="subtitle">{{ errorText() }}</p>
            <div class="auth-footer"><a routerLink="/login" class="link">Back to sign in</a></div>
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
        error === 'bad_state' ? 'The sign-in session expired. Please try again.' :
        error === 'not_configured' ? 'Google sign-in is not set up yet. Use email and password.' :
        error === 'google_failed' ? 'Google did not confirm your account. Please try again.' :
        'No sign-in code was provided.'
      );
      return;
    }
    this.authService.completeGoogleSignIn(code).subscribe({
      next: (profileComplete) => {
        this.router.navigate([profileComplete ? '/dashboard' : '/complete-profile']);
      },
      error: () => {
        this.working.set(false);
        this.errorText.set('The sign-in code expired or was already used. Please sign in again.');
      }
    });
  }
}
