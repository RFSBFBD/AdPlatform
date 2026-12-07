import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [TPipe, CommonModule, ReactiveFormsModule, RouterLink, ButtonComponent, BrandLogoComponent],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h2 class="title">{{ 'auth.choose_a_new_password' | t }}</h2>
          @if (email) { <p class="subtitle">for {{ email }}</p> }
        </div>

        @if (errorMessage()) {
          <div class="alert-error" role="alert"><span>{{ errorMessage() }}</span></div>
        }

        @if (done()) {
          <div class="alert-ok" role="status">{{ 'auth.your_password_was_changed_you' | t }}</div>
          <div class="auth-footer"><a routerLink="/login" class="link">{{ 'auth.go_to_sign_in' | t }}</a></div>
        } @else if (!hasLink) {
          <div class="alert-error">{{ 'auth.this_reset_link_is_incomplete' | t }}</div>
          <div class="auth-footer"><a routerLink="/forgot-password" class="link">{{ 'auth.request_a_new_link' | t }}</a></div>
        } @else {
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="auth-form">
            <div class="form-group">
              <label for="password" class="form-label">{{ 'auth.new_password' | t }}</label>
              <input id="password" type="password" formControlName="password" class="form-input" autocomplete="new-password" />
              @if (form.controls.password.touched && form.controls.password.invalid) {
                <span class="field-error">{{ 'auth.password_rules' | t }}</span>
              }
            </div>
            <div class="form-group">
              <label for="password_confirmation" class="form-label">{{ 'auth.confirm_new_password' | t }}</label>
              <input id="password_confirmation" type="password" formControlName="password_confirmation" class="form-input" autocomplete="new-password" />
              @if (mismatch()) {
                <span class="field-error">{{ 'auth.passwords_do_not_match' | t }}</span>
              }
            </div>
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="isLoading()" [disabled]="form.invalid || mismatch()">
                <span>{{ 'auth.change_password' | t }}</span>
              </app-button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
  styles: [`
    .auth-wrapper { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1.5rem; background-color: var(--bg-app); }
    .auth-card { background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.5rem 2.25rem; width: 100%; max-width: 440px; box-shadow: var(--shadow-lg); }
    .auth-header { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.85rem; margin-bottom: 2rem; }
    .title { font-size: 1.5rem; font-weight: 700; color: var(--text-main); letter-spacing: -0.02em; }
    .subtitle { font-size: 0.875rem; color: var(--text-muted); }
    .alert-error { background-color: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .alert-ok { background-color: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .auth-form { display: flex; flex-direction: column; gap: 1.25rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
    .form-label { font-size: 0.8rem; font-weight: 600; color: var(--text-main); }
    .form-input { width: 100%; padding: 0.65rem 0.85rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); font-size: 0.9rem; background: var(--bg-app); color: var(--text-main); }
    .field-error { font-size: 0.75rem; color: var(--danger-text); }
    .auth-footer { margin-top: 1.5rem; text-align: center; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
  `]
})
export class ResetPasswordComponent {
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);

  /** Firebase sends oobCode; the app's own mailer sends token + email. Both land here. */
  readonly oobCode = this.route.snapshot.queryParamMap.get('oobCode');
  readonly token = this.route.snapshot.queryParamMap.get('token');
  readonly email = this.route.snapshot.queryParamMap.get('email');
  readonly hasLink = Boolean(this.oobCode) || Boolean(this.token && this.email);

  readonly form = this.fb.group({
    password: ['', [Validators.required, Validators.minLength(12), ResetPasswordComponent.strongPassword]],
    password_confirmation: ['', Validators.required]
  });

  /** Twelve characters with upper and lower case, a digit and a symbol. */
  private static strongPassword(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '');
    if (value.length < 12) return { passwordLength: true };
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
      return { passwordMix: true };
    }
    return null;
  }
  readonly isLoading = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);

  mismatch(): boolean {
    const c = this.form.controls.password_confirmation;
    return c.touched && c.value !== this.form.controls.password.value;
  }

  onSubmit(): void {
    if (this.form.invalid || this.mismatch() || !this.hasLink) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const password = this.form.value.password!;
    const password_confirmation = this.form.value.password_confirmation!;
    const request = this.oobCode
      ? this.authService.firebaseReset({ oobCode: this.oobCode, password, password_confirmation })
      : this.authService.resetPassword({ email: this.email!, token: this.token!, password, password_confirmation });
    request.subscribe({
      next: () => { this.isLoading.set(false); this.done.set(true); },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(this.i18n.t('auth.this_reset_link_is_invalid'));
      }
    });
  }
}
