import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/** Shown once after a first-time Google sign-in: collects name, WhatsApp and plan while the account is pending. */
@Component({
  selector: 'app-complete-profile',
  standalone: true,
  imports: [TPipe, CommonModule, ReactiveFormsModule, RouterLink, ButtonComponent, BrandLogoComponent],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h2 class="title">{{ 'auth.almost_done' | t }}</h2>
          <p class="subtitle">{{ 'auth.tell_us_a_few_details' | t }}</p>
        </div>

        @if (errorMessage()) {
          <div class="alert-error" role="alert"><span>{{ errorMessage() }}</span></div>
        }

        @if (done()) {
          <div class="alert-ok" role="status">
            Your details are in. Your account is pending approval and we will activate it shortly.
            We will reach you on WhatsApp if anything is missing.
          </div>
          <div class="auth-footer"><a routerLink="/login" class="link">{{ 'auth.back_to_sign_in' | t }}</a></div>
        } @else {
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="auth-form">
            <div class="form-group">
              <label for="name" class="form-label">{{ 'auth.your_name' | t }}</label>
              <input id="name" type="text" formControlName="name" class="form-input" autocomplete="name" />
            </div>
            <div class="form-group">
              <label for="whatsapp" class="form-label">{{ 'auth.whatsapp_number' | t }}</label>
              <input id="whatsapp" type="tel" formControlName="whatsapp" class="form-input" placeholder="+20…" autocomplete="tel" />
            </div>
            <div class="form-group">
              <label for="plan" class="form-label">{{ 'auth.plan' | t }}</label>
              <select id="plan" formControlName="plan" class="form-input">
                <option value="starter">Starter</option>
                <option value="agency">Agency</option>
                <option value="pro">Pro</option>
              </select>
            </div>
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="isLoading()" [disabled]="form.invalid">
                <span>{{ 'auth.finish_setup' | t }}</span>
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
    .subtitle { font-size: 0.875rem; color: var(--text-muted); line-height: 1.4; }
    .alert-error { background-color: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; }
    .alert-ok { background-color: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; line-height: 1.5; }
    .auth-form { display: flex; flex-direction: column; gap: 1.25rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
    .form-label { font-size: 0.8rem; font-weight: 600; color: var(--text-main); }
    .form-input { width: 100%; padding: 0.65rem 0.85rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); font-size: 0.9rem; background: var(--bg-app); color: var(--text-main); }
    .auth-footer { margin-top: 1.5rem; text-align: center; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
  `]
})
export class CompleteProfileComponent {
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    whatsapp: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9 -]{6,30}$/)]],
    plan: ['starter', Validators.required]
  });
  readonly isLoading = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    // No session after a Google sign-in means there is nothing to complete.
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login']);
    }
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const { name, whatsapp, plan } = this.form.value;
    this.authService.completeProfile({ name: name!, whatsapp: whatsapp!, plan: plan! }).subscribe({
      next: () => { this.isLoading.set(false); this.done.set(true); },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(this.i18n.t('auth.could_not_save_your_details'));
      }
    });
  }
}
