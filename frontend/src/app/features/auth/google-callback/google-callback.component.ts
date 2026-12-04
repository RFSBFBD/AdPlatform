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
            <h2 class="title">جارٍ تسجيل دخولك عبر Google…</h2>
            <p class="subtitle">لحظة من فضلك.</p>
          } @else {
            <h2 class="title">لم يكتمل تسجيل الدخول عبر Google</h2>
            <p class="subtitle">{{ errorText() }}</p>
            <div class="auth-footer"><a routerLink="/login" class="link">العودة إلى تسجيل الدخول</a></div>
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
        error === 'bad_state' ? 'انتهت جلسة تسجيل الدخول. حاول مرة أخرى.' :
        error === 'not_configured' ? 'تسجيل الدخول عبر Google غير مفعّل بعد. استخدم البريد وكلمة المرور.' :
        error === 'google_failed' ? 'لم تؤكد Google حسابك. حاول مرة أخرى.' :
        'لم يصل رمز تسجيل الدخول.'
      );
      return;
    }
    this.authService.completeGoogleSignIn(code).subscribe({
      next: (profileComplete) => {
        this.router.navigate([profileComplete ? '/dashboard' : '/complete-profile']);
      },
      error: () => {
        this.working.set(false);
        this.errorText.set('انتهى رمز تسجيل الدخول أو سبق استخدامه. سجّل الدخول من جديد.');
      }
    });
  }
}
