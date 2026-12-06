import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { isAdminApp } from '../../../core/admin-mode';
import { LandingHeaderComponent } from '../../../shared/landing-header/landing-header.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [TPipe, CommonModule, ReactiveFormsModule, RouterLink, ButtonComponent, BrandLogoComponent, IconComponent, LandingHeaderComponent],
  template: `
    <app-landing-header [lang]="lang()" (toggleLang)="toggleLang()"></app-landing-header>
    <div class="login-wrapper">
      <aside class="brand-panel" aria-hidden="true">
        <div class="bp-brand">
          <app-brand-logo [size]="44"></app-brand-logo>
          <span class="bp-name">Qarrarat</span>
        </div>
        <div class="bp-mid">
          <p class="bp-kicker">Cross-channel intelligence</p>
          <h2 class="bp-title">{{ 'auth.unified_cross_channel_advertising_analytics' | t }}</h2>
          <ul class="bp-plats">
            <li>Meta</li><li>Google Ads</li><li>TikTok</li><li>Snapchat</li><li>X Ads</li>
          </ul>
        </div>
        <div class="bp-bars" aria-hidden="true">
          <span style="height:38%"></span><span style="height:62%"></span><span style="height:48%"></span><span style="height:82%"></span><span style="height:66%"></span><span style="height:94%"></span>
        </div>
      </aside>
      <div class="login-card">
        <button type="button" class="login-lang" (click)="toggleLang()">{{ 'lang.switch' | t }}</button>
        <div class="login-header">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h2 class="title">{{ 'auth.sign_in_to_qarrarat' | t }}</h2>
          <p class="subtitle">{{ 'auth.unified_cross_channel_advertising_analytics' | t }}</p>
        </div>

        @if (errorMessage()) {
          <div class="alert-error" role="alert">
            <app-icon name="alert" [size]="16"></app-icon>
            <span>{{ errorMessage() }}</span>
          </div>
        }
        @if (contactWhatsApp()) {
          <a class="alert-error whats" href="https://wa.me/201055370118" target="_blank" rel="noopener">
            <span>{{ 'auth.for_more_information_chat_with' | t }}</span>
          </a>
        }

        <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="login-form">
          <div class="form-group">
            <label for="email" class="form-label">{{ 'auth.work_email' | t }}</label>
            <input
              id="email"
              type="email"
              formControlName="email"
              class="form-input"
              placeholder="name@company.com"
              autocomplete="email"
              [class.invalid]="isFieldInvalid('email')"
            />
            @if (isFieldInvalid('email')) {
              <span class="field-error">{{ 'auth.please_enter_a_valid_email' | t }}</span>
            }
          </div>

          <div class="form-group">
            <div class="label-row">
              <label for="password" class="form-label">{{ 'auth.password' | t }}</label>
              <a routerLink="/forgot-password" class="forgot-link">{{ 'auth.forgot_password' | t }}</a>
            </div>
            <div class="password-wrapper">
              <input
                id="password"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="password"
                class="form-input password-input"
                placeholder="••••••••••••"
                autocomplete="current-password"
                [class.invalid]="isFieldInvalid('password')"
              />
              <button 
                type="button" 
                class="pwd-toggle" 
                (click)="showPassword.update(v => !v)"
                [title]="'auth.toggle_password_visibility' | t"
              >
                <app-icon [name]="showPassword() ? 'eye-off' : 'eye'" [size]="16"></app-icon>
              </button>
            </div>
            @if (isFieldInvalid('password')) {
              <span class="field-error">{{ 'auth.password_is_required' | t }}</span>
            }
          </div>

          <div class="form-actions">
            <app-button
              type="submit"
              variant="primary"
              [fullWidth]="true"
              [loading]="isLoading()"
              [disabled]="loginForm.invalid"
            >
              <span>{{ 'auth.sign_in_to_dashboard' | t }}</span>
            </app-button>
          </div>
        </form>

        <div class="divider"><span>{{ 'auth.or' | t }}</span></div>

        <button type="button" class="google-btn" (click)="signInWithGoogle()">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45c-.28 1.48-1.12 2.73-2.39 3.57v2.97h3.87c2.26-2.09 3.57-5.16 3.57-8.73z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-2.97c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.06C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.63H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.37l3.98-3.06z"/>
            <path fill="#EA4335" d="M12 4.73c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.63l3.98 3.06C6.22 6.84 8.87 4.73 12 4.73z"/>
          </svg>
          <span>{{ 'auth.sign_in_with_google' | t }}</span>
        </button>

        @if (!adminMode) {
          <div class="signup-row">
            <span>{{ 'auth.no_account_yet' | t }}</span>
            <a routerLink="/register" class="signup-link">{{ 'auth.create_account' | t }}</a>
          </div>
        }

        <div class="login-footer">
          <span class="security-notice">
            <app-icon name="key" [size]="13"></app-icon>
            <span>{{ 'auth.passwords_are_stored_hashed_and' | t }}</span>
          </span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-lang { position: absolute; inset-inline-end: 14px; top: 12px; background: transparent; border: 1px solid var(--border-subtle); color: var(--text-muted); border-radius: 8px; padding: 4px 10px; font: inherit; font-size: 0.76rem; cursor: pointer; }
    .login-lang:hover { color: var(--primary); border-color: var(--primary); }
    .login-wrapper {
      min-height: calc(100vh - 65px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background-color: var(--bg-app);
    }

    .login-card {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-xl);
      padding: 2.5rem 2.25rem;
      width: 100%;
      max-width: 440px;
      box-shadow: var(--shadow-lg);
    }

    .login-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 0.85rem;
      margin-bottom: 2rem;
    }

    .title {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--text-main);
      letter-spacing: -0.02em;
    }

    .subtitle {
      font-size: 0.875rem;
      color: var(--text-muted);
      line-height: 1.4;
    }

    a.alert-error.whats { text-decoration: none; margin-top: -0.5rem; margin-bottom: 1.25rem; }
    .alert-error {
      background-color: var(--danger-bg);
      border: 1px solid var(--danger);
      color: var(--danger-text);
      padding: 0.75rem 1rem;
      border-radius: var(--radius-md);
      font-size: 0.875rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 1.25rem;
    }

    .login-form {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .password-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }

    .password-input {
      padding-inline-end: 2.5rem;
    }

    .pwd-toggle {
      position: absolute;
      inset-inline-end: 0.75rem;
      color: var(--text-muted);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem;
      cursor: pointer;
    }

    .pwd-toggle:hover {
      color: var(--text-main);
    }

    .field-error {
      font-size: 0.75rem;
      color: var(--danger-text);
    }

    .form-actions {
      margin-top: 0.5rem;
    }

    .label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .forgot-link {
      font-size: 0.75rem;
      color: var(--accent, #4f46e5);
      text-decoration: none;
    }

    .forgot-link:hover {
      text-decoration: underline;
    }

    .divider {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 1.25rem 0;
      color: var(--text-muted);
      font-size: 0.75rem;
    }

    .divider::before,
    .divider::after {
      content: '';
      flex: 1;
      border-top: 1px solid var(--border-subtle);
    }

    .google-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.6rem;
      width: 100%;
      padding: 0.65rem 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      color: var(--text-main);
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
    }

    .google-btn:hover {
      background: var(--bg-app);
    }

    .signup-row {
      margin-top: 1.25rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      font-size: 0.875rem;
      color: var(--text-subtle);
    }

    .signup-link {
      font-weight: 600;
      color: var(--accent, #4f46e5);
      text-decoration: none;
      border: 1px solid currentColor;
      border-radius: 8px;
      padding: 0.35rem 0.8rem;
    }

    .signup-link:hover {
      background: rgba(79, 70, 229, 0.08);
    }

    .login-footer {
      margin-top: 2rem;
      text-align: center;
      border-top: 1px solid var(--border-subtle);
      padding-top: 1.25rem;
    }

    .security-notice {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.75rem;
      color: var(--text-subtle);
    }
  
    /* Identity skin: burgundy / cream / gold, matching the landing page. */
    .login-wrapper { background: #4a0e27; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .login-card { background: #2a0817; border-color: rgba(246,233,220,.18); border-radius: 22px; color: #f6e9dc; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
    .title { color: #f6e9dc; font-family: Kufam, Almarai, system-ui, sans-serif; }
    .subtitle { color: #d9c0b3; }
    .form-label { color: #f6e9dc; }
    .form-input { background: #4a0e27; border: 1.5px solid rgba(246,233,220,.28); color: #f6e9dc; border-radius: 12px; }
    .form-input:focus { border-color: #e9b44c; outline: none; }
    .form-input::placeholder { color: rgba(217,192,179,.7); }
    .google-btn { background: transparent; border-color: rgba(246,233,220,.3); color: #f6e9dc; border-radius: 999px; }
    .google-btn:hover { background: rgba(246,233,220,.08); }
    .divider { color: #d9c0b3; }
    .divider::before, .divider::after { border-top-color: rgba(246,233,220,.18); }
    .forgot-link, .signup-link { color: #e9b44c; }
    .signup-row, .login-footer, .security-notice { color: #d9c0b3; }
    .login-lang { color: #d9c0b3; border-color: rgba(246,233,220,.3); border-radius: 999px; }
    .login-lang:hover { color: #e9b44c; border-color: #e9b44c; }
    .alert-error { background: rgba(255,122,107,.14); border-color: #ff7a6b; color: #ffb3a8; }
    .field-error { color: #ffb3a8; }
    .pwd-toggle { color: #d9c0b3; }
    .login-form button[type='submit'] { background: #e9b44c; color: #4a0e27; border-color: #e9b44c; border-radius: 999px; font-weight: 800; }

      .form-actions ::ng-deep button, .form-actions ::ng-deep .btn { background: #e9b44c !important; color: #4a0e27 !important; border-color: #e9b44c !important; border-radius: 999px; font-weight: 800; }
    .form-actions ::ng-deep button:disabled { opacity: .55; }

    /* Split layout: branded panel on the inline-start side, form on the other. */
    .login-wrapper { display: grid; grid-template-columns: 1.05fr .95fr; align-items: stretch; padding: 0; background: #4a0e27; }
    .brand-panel { display: flex; flex-direction: column; justify-content: space-between; gap: 32px; padding: 56px 5vw; background: linear-gradient(160deg, #4a0e27 0%, #2a0817 100%); border-inline-end: 1px solid rgba(233,180,76,.28); }
    .bp-brand { display: flex; align-items: center; gap: 12px; }
    .bp-name { font-family: Kufam, Almarai, system-ui, sans-serif; font-weight: 800; font-size: 24px; color: #f6e9dc; }
    .bp-kicker { margin: 0 0 10px; font-size: 13px; letter-spacing: .16em; text-transform: uppercase; color: #e9b44c; font-weight: 700; }
    .bp-title { margin: 0; font-family: Kufam, Almarai, system-ui, sans-serif; font-size: clamp(24px, 2.4vw, 34px); line-height: 1.45; color: #f6e9dc; max-width: 20ch; }
    .bp-plats { list-style: none; display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 26px 0 0; }
    .bp-plats li { padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(246,233,220,.28); color: #d9c0b3; font-size: 13px; font-weight: 700; }
    .bp-bars { display: flex; align-items: flex-end; gap: 10px; height: 120px; }
    .bp-bars span { flex: 1; border-radius: 8px 8px 0 0; background: linear-gradient(180deg, rgba(233,180,76,.95), rgba(233,180,76,.35)); }
    .login-card { align-self: center; justify-self: center; margin: 48px 24px; box-shadow: none; }
    @media (max-width: 900px) {
      .login-wrapper { grid-template-columns: 1fr; }
      .brand-panel { border-inline-end: 0; border-bottom: 1px solid rgba(233,180,76,.28); padding: 26px 6vw 22px; gap: 14px; }
      .bp-kicker, .bp-bars { display: none; }
      .bp-title { font-size: 19px; max-width: none; }
      .bp-plats { margin-top: 12px; }
      .bp-plats li { font-size: 12px; padding: 5px 11px; }
      .login-card { margin: 20px auto 36px; }
    }
    @media (max-width: 900px) {
      .login-card .login-header { display: none; }
    }
    @media (max-height: 780px) and (min-width: 901px) {
      .login-card { padding: 1.6rem 1.6rem; margin: 20px 16px; }
      .login-header { margin-bottom: 1rem; }
    }
`]
})
export class LoginComponent {
  /** The admin console has no self sign-up: hide the create-account link there. */
  readonly adminMode = isAdminApp();
  private readonly i18n = inject(I18nService);
  readonly lang = this.i18n.lang;

  /** The sign-in screen had no way to switch language; every other auth screen has one. */
  toggleLang(): void {
    this.i18n.toggle();
  }
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    const googleError = this.route.snapshot.queryParamMap.get('google_error');
    if (googleError) {
      this.errorMessage.set(
        googleError === 'not_configured' ? this.i18n.t('auth.google_sign_in_is_not') :
        googleError === 'bad_state' ? this.i18n.t('auth.the_google_sign_in_session') :
        this.i18n.t('auth.google_sign_in_did_not_2')
      );
    }
  }

  signInWithGoogle(): void {
    this.errorMessage.set(null);
    this.authService.googleConsentUrl().subscribe({
      next: (url) => { window.location.href = url; },
      error: (err) => {
        this.errorMessage.set(err?.status === 503
          ? this.i18n.t('auth.google_sign_in_is_not')
          : this.i18n.t('auth.could_not_start_google_sign'));
      }
    });
  }

  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly contactWhatsApp = signal<boolean>(false);
  readonly showPassword = signal<boolean>(false);

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  isFieldInvalid(fieldName: 'email' | 'password'): boolean {
    const field = this.loginForm.get(fieldName);
    return !!field && field.invalid && (field.dirty || field.touched);
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.login(this.loginForm.getRawValue()).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.isLoading.set(false);
        const code = err.error?.error?.code;
        // The admin console mounts no waiting page, so it must say why instead of
        // bouncing the owner back to a login form with no message.
        if (code === 'ACCOUNT_PENDING' && err.data?.status_token && !isAdminApp()) {
          this.authService.setPendingToken(err.data.status_token);
          this.router.navigate(['/pending']);
          return;
        }
        this.contactWhatsApp.set(['ACCOUNT_PENDING', 'ACCOUNT_SUSPENDED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_INACTIVE', 'TRIAL_EXPIRED'].includes(code));
        const msg = err.error?.error?.message || this.i18n.t('auth.login_failed_please_check_your');
        this.errorMessage.set(msg);
      }
    });
  }
}
