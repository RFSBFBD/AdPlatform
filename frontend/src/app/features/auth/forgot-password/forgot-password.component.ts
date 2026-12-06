import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { LandingHeaderComponent } from '../../../shared/landing-header/landing-header.component';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [TPipe, CommonModule, ReactiveFormsModule, RouterLink, ButtonComponent, BrandLogoComponent, LandingHeaderComponent],
  template: `
    <app-landing-header [lang]=\"lang()\" (toggleLang)=\"toggleLang()\"></app-landing-header>
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h2 class="title">{{ 'auth.reset_your_password' | t }}</h2>
          <p class="subtitle">{{ 'auth.enter_your_work_email_and' | t }}</p>
        </div>

        @if (errorMessage()) {
          <div class="alert-error" role="alert"><span>{{ errorMessage() }}</span></div>
        }

        @if (sent()) {
          <div class="alert-ok" role="status">
            If that email is registered, a reset link is on its way. The link is valid for 60 minutes.
          </div>
          <div class="auth-footer">
            <a routerLink="/login" class="link">{{ 'auth.back_to_sign_in' | t }}</a>
          </div>
        } @else {
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="auth-form">
            <div class="form-group">
              <label for="email" class="form-label">{{ 'auth.work_email' | t }}</label>
              <input
                id="email"
                type="email"
                formControlName="email"
                class="form-input"
                placeholder="name@company.com"
                autocomplete="email"
              />
            </div>
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="isLoading()" >
                <span>{{ 'auth.send_reset_link' | t }}</span>
              </app-button>
            </div>
          </form>
          <div class="auth-footer">
            <a routerLink="/login" class="link">{{ 'auth.back_to_sign_in' | t }}</a>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .auth-wrapper { min-height: calc(100vh - 65px); display: flex; align-items: center; justify-content: center; padding: 1.5rem; background-color: var(--bg-app); }
    .auth-card { background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.5rem 2.25rem; width: 100%; max-width: 440px; box-shadow: var(--shadow-lg); }
    .auth-header { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.85rem; margin-bottom: 2rem; }
    .title { font-size: 1.5rem; font-weight: 700; color: var(--text-main); letter-spacing: -0.02em; }
    .subtitle { font-size: 0.875rem; color: var(--text-muted); line-height: 1.4; }
    .alert-error { background-color: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .alert-ok { background-color: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .auth-form { display: flex; flex-direction: column; gap: 1.25rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
    .form-label { font-size: 0.8rem; font-weight: 600; color: var(--text-main); }
    .form-input { width: 100%; padding: 0.65rem 0.85rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); font-size: 0.9rem; background: var(--bg-app); color: var(--text-main); }
    .auth-footer { margin-top: 1.5rem; text-align: center; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
    .link:hover { text-decoration: underline; }
  
    /* Identity skin: burgundy / cream / gold, matching the landing page. */
    .auth-wrapper { background: #4a0e27; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .auth-card { background: #2a0817; border-color: rgba(246,233,220,.18); border-radius: 22px; color: #f6e9dc; }
    .title { color: #f6e9dc; font-family: Kufam, Almarai, system-ui, sans-serif; }
    .subtitle, .hint, .auth-footer { color: #d9c0b3; }
    .form-label { color: #f6e9dc; }
    .form-input { background: #4a0e27; border: 1.5px solid rgba(246,233,220,.28); color: #f6e9dc; border-radius: 12px; }
    .form-input:focus { border-color: #e9b44c; outline: none; }
    .link { color: #e9b44c; }
    .alert-error { background: rgba(255,122,107,.14); border-color: #ff7a6b; color: #ffb3a8; }
    .alert-ok { background: rgba(233,180,76,.12); border-color: #e9b44c; color: #f6e9dc; }
    button[type='submit'] { background: #e9b44c; color: #4a0e27; border-color: #e9b44c; border-radius: 999px; font-weight: 800; }

  `]
})
export class ForgotPasswordComponent {
  private readonly i18n = inject(I18nService);
  readonly lang = this.i18n.lang;

  toggleLang(): void { this.i18n.toggle(); }
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  readonly form = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
  readonly isLoading = signal(false);
  readonly sent = signal(false);
  readonly errorMessage = signal<string | null>(null);

  onSubmit(): void {
    if (this.form.invalid) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.authService.forgotPassword(this.form.value.email!).subscribe({
      next: () => { this.isLoading.set(false); this.sent.set(true); },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.status === 429 ? this.i18n.t('auth.too_many_attempts_please_wait') : this.i18n.t('auth.something_went_wrong_please_try'));
      }
    });
  }
}
