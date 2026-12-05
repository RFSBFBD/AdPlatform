import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { VerificationService, apiErrorMessage } from '../../../core/services/verification.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';

/**
 * Shown once after a first-time Google sign-in. Collects the name, a WhatsApp
 * number confirmed with a code, and the plan. The account then gets a code on
 * its email and waits for the owner's approval.
 */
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

        @if (stage() === 'waiting') {
          <div class="alert-ok" role="status">
            <b>{{ 'auth.waiting_for_approval' | t }}</b>
            <span>{{ 'auth.waiting_for_approval_body' | t }}</span>
          </div>
          <div class="auth-footer">
            <a routerLink="/pending" class="link">{{ 'auth.go_to_status_page' | t }}</a>
          </div>
        } @else if (stage() === 'email') {
          <p class="subtitle">{{ 'auth.verify_email_body' | t }}</p>
          <form (ngSubmit)="verifyEmail()" class="auth-form">
            <div class="form-group">
              <label for="email-code" class="form-label">{{ 'auth.verify_email_code' | t }}</label>
              <input id="email-code" type="text" inputmode="numeric" maxlength="6" [value]="emailCode()"
                     (input)="emailCode.set($any($event.target).value)" class="form-input" dir="ltr" autocomplete="one-time-code" />
              @if (devCode()) { <small class="dev">{{ 'auth.test_mode_code' | t }}: <b dir="ltr">{{ devCode() }}</b></small> }
            </div>
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="emailBusy()" [disabled]="!emailCode()">
                <span>{{ 'auth.confirm_code' | t }}</span>
              </app-button>
            </div>
          </form>
          <button type="button" class="resend" [disabled]="resendLeft() > 0 || emailBusy()" (click)="resendEmail()">
            {{ resendLeft() > 0 ? ('auth.resend_in' | t) + ' ' + resendLeft() + 's' : ('auth.resend_code' | t) }}
          </button>
        } @else {
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="auth-form">
            <div class="form-group">
              <label for="name" class="form-label">{{ 'auth.your_name' | t }}</label>
              <input id="name" type="text" formControlName="name" class="form-input" autocomplete="name" />
            </div>
            <div class="form-group">
              <label for="whatsapp" class="form-label">{{ 'auth.whatsapp_number' | t }}</label>
              <input id="whatsapp" type="tel" formControlName="whatsapp" class="form-input" placeholder="+20…" autocomplete="tel" dir="ltr" />
              <small class="hint">{{ 'auth.verify_whatsapp_hint' | t }}</small>
            </div>

            @if (verifiedToken()) {
              <p class="ok">{{ 'auth.whatsapp_confirmed' | t }}</p>
            } @else {
              <div class="otp">
                @if (!codeSent()) {
                  <button type="button" class="mini" [disabled]="codeBusy() || form.controls.whatsapp.invalid" (click)="sendCode()">
                    {{ codeBusy() ? ('auth.sending' | t) : ('auth.send_code' | t) }}
                  </button>
                } @else {
                  <div class="otprow">
                    <input type="text" inputmode="numeric" maxlength="6" [value]="code()"
                           (input)="code.set($any($event.target).value)" class="form-input" dir="ltr" [placeholder]="'auth.code_placeholder' | t" />
                    <button type="button" class="mini solid" [disabled]="verifyBusy() || !code()" (click)="verifyCode()">
                      {{ verifyBusy() ? ('auth.checking' | t) : ('auth.confirm_code' | t) }}
                    </button>
                  </div>
                  <button type="button" class="resend" [disabled]="resendLeft() > 0 || codeBusy()" (click)="sendCode()">
                    {{ resendLeft() > 0 ? ('auth.resend_in' | t) + ' ' + resendLeft() + 's' : ('auth.resend_code' | t) }}
                  </button>
                }
                @if (otpError()) { <span class="otperr">{{ otpError() }}</span> }
                @if (devCode()) { <small class="dev">{{ 'auth.test_mode_code' | t }}: <b dir="ltr">{{ devCode() }}</b></small> }
              </div>
            }

            <div class="form-group">
              <label for="plan" class="form-label">{{ 'auth.plan' | t }}</label>
              <select id="plan" formControlName="plan" class="form-input">
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="agency">Agency</option>
                <option value="pro">Pro</option>
              </select>
            </div>
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="isLoading()" [disabled]="form.invalid || !verifiedToken()">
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
    .alert-ok { background-color: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); padding: 0.75rem 1rem; border-radius: var(--radius-md); font-size: 0.875rem; margin-bottom: 1.25rem; line-height: 1.6; display: grid; gap: 0.35rem; }
    .auth-form { display: flex; flex-direction: column; gap: 1.25rem; }
    .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
    .form-label { font-size: 0.8rem; font-weight: 600; color: var(--text-main); }
    .form-input { width: 100%; padding: 0.65rem 0.85rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); font-size: 0.9rem; background: var(--bg-app); color: var(--text-main); }
    .hint { font-size: 0.75rem; color: var(--text-muted); }
    .ok { color: #059669; font-weight: 600; font-size: 0.85rem; }
    .otp { display: grid; gap: 0.5rem; }
    .otprow { display: flex; gap: 0.5rem; }
    .mini { border: 1px solid var(--border-subtle); background: var(--bg-app); color: var(--text-main); border-radius: var(--radius-md); padding: 0.55rem 0.9rem; font-size: 0.85rem; cursor: pointer; }
    .mini.solid { background: var(--accent, #4f46e5); color: #fff; border-color: transparent; }
    .mini[disabled] { opacity: 0.55; cursor: default; }
    .resend { background: none; border: 0; color: var(--text-muted); font-size: 0.78rem; text-decoration: underline; cursor: pointer; text-align: start; padding: 0; }
    .otperr { color: var(--danger, #dc2626); font-size: 0.8rem; }
    .dev { color: var(--accent, #4f46e5); font-size: 0.8rem; }
    .auth-footer { margin-top: 1.5rem; text-align: center; }
    .link { color: var(--accent, #4f46e5); font-size: 0.85rem; text-decoration: none; }
  `]
})
export class CompleteProfileComponent {
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly verification = inject(VerificationService);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    whatsapp: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9 -]{6,30}$/)]],
    plan: ['starter', Validators.required]
  });
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly stage = signal<'form' | 'email' | 'waiting'>('form');

  readonly codeSent = signal(false);
  readonly code = signal('');
  readonly codeBusy = signal(false);
  readonly verifyBusy = signal(false);
  readonly otpError = signal<string | null>(null);
  readonly verifiedToken = signal<string | null>(null);
  readonly devCode = signal<string | null>(null);
  readonly resendLeft = signal(0);

  readonly emailCode = signal('');
  readonly emailBusy = signal(false);

  constructor() {
    // No session after a Google sign-in means there is nothing to complete.
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login']);
    }
  }

  sendCode(): void {
    const phone = (this.form.controls.whatsapp.value || '').trim();
    if (!phone) { this.form.controls.whatsapp.markAsTouched(); return; }
    this.codeBusy.set(true);
    this.otpError.set(null);
    this.verification.sendWhatsappCode(phone).subscribe({
      next: (delivery) => {
        this.codeBusy.set(false);
        this.codeSent.set(true);
        this.devCode.set(delivery.test_code ?? null);
        this.startCountdown(delivery.resend_in ?? 60);
      },
      error: (err) => {
        this.codeBusy.set(false);
        this.otpError.set(apiErrorMessage(err, this.i18n.t('auth.could_not_save_your_details')));
      },
    });
  }

  verifyCode(): void {
    const phone = (this.form.controls.whatsapp.value || '').trim();
    this.verifyBusy.set(true);
    this.otpError.set(null);
    this.verification.verifyWhatsappCode(phone, this.code()).subscribe({
      next: (res) => {
        this.verifyBusy.set(false);
        this.verifiedToken.set(res.verification_token);
        this.devCode.set(null);
      },
      error: (err) => {
        this.verifyBusy.set(false);
        this.otpError.set(apiErrorMessage(err, this.i18n.t('auth.code_not_correct')));
      },
    });
  }

  onSubmit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (!this.verifiedToken()) { this.otpError.set(this.i18n.t('auth.verify_whatsapp_hint')); return; }
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const { name, whatsapp, plan } = this.form.value;
    this.authService.completeProfile({
      name: name!, whatsapp: whatsapp!, plan: plan!, phone_token: this.verifiedToken()!,
    }).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const verification = res?.data?.email_verification;
        if (res?.data?.email_verified) {
          this.stage.set('waiting');
          return;
        }
        this.devCode.set(verification?.test_code ?? null);
        this.startCountdown(verification?.resend_in ?? 60);
        this.stage.set('email');
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(apiErrorMessage(err, this.i18n.t('auth.could_not_save_your_details')));
      }
    });
  }

  verifyEmail(): void {
    if (!this.emailCode()) return;
    this.emailBusy.set(true);
    this.errorMessage.set(null);
    this.verification.verifyEmailCode(this.emailCode()).subscribe({
      next: () => {
        this.emailBusy.set(false);
        this.devCode.set(null);
        this.stage.set('waiting');
      },
      error: (err) => {
        this.emailBusy.set(false);
        this.errorMessage.set(apiErrorMessage(err, this.i18n.t('auth.code_not_correct')));
      }
    });
  }

  resendEmail(): void {
    this.emailBusy.set(true);
    this.verification.sendEmailCode().subscribe({
      next: (delivery) => {
        this.emailBusy.set(false);
        this.devCode.set(delivery.test_code ?? null);
        this.startCountdown(delivery.resend_in ?? 60);
      },
      error: (err) => {
        this.emailBusy.set(false);
        this.errorMessage.set(apiErrorMessage(err, this.i18n.t('auth.something_went_wrong_please_try')));
      }
    });
  }

  private startCountdown(seconds: number): void {
    this.resendLeft.set(seconds);
    const timer = setInterval(() => {
      const next = this.resendLeft() - 1;
      this.resendLeft.set(next > 0 ? next : 0);
      if (next <= 0) clearInterval(timer);
    }, 1000);
  }
}
