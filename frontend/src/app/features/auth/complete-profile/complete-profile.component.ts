import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { VerificationService, apiErrorMessage } from '../../../core/services/verification.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { LandingHeaderComponent } from '../../../shared/landing-header/landing-header.component';
import { CodeInputComponent } from '../../../shared/code-input/code-input.component';
import { PlanCardsComponent, PlanChoice } from '../../../shared/plan-cards/plan-cards.component';
import { PlansService } from '../../../core/services/plans.service';
import { DEMO_CONTACT_URL } from '../../landing/landing.content';

/**
 * Shown once after a first-time Google sign-in. Collects the name, a WhatsApp
 * number confirmed with a code, and the plan. The account then gets a code on
 * its email and waits for the owner's approval.
 */
@Component({
  selector: 'app-complete-profile',
  standalone: true,
  imports: [TPipe, CommonModule, ReactiveFormsModule, RouterLink, ButtonComponent, BrandLogoComponent, LandingHeaderComponent, CodeInputComponent, PlanCardsComponent],
  template: `
    <app-landing-header [lang]=\"lang()\" (toggleLang)=\"toggleLang()\"></app-landing-header>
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
          <p class="subtitle">{{ (deliveryMessage() ? 'auth.verify_email_failed_body' : (linkSent() ? 'auth.verify_email_link_body' : 'auth.verify_email_body')) | t }}</p>
          <p class="hint">{{ lang() === 'ar' ? 'لو مش لاقي الرسالة، شوف مجلد الرسائل غير المرغوب فيها (Spam) أو All Mail.' : 'If you cannot find the email, check your spam folder or All Mail.' }}</p>
          @if (deliveryMessage()) {
            <div class="alert-error" role="alert">
              <span>{{ deliveryMessage() }}</span>
              <a class="wa-link" [href]="contactUrl" target="_blank" rel="noopener">
                {{ lang() === 'ar' ? 'تواصل معنا على واتساب' : 'Contact us on WhatsApp' }}
              </a>
            </div>
          }
          @if (linkSent()) {
            <div class="alert-ok" role="status">
              <b>{{ 'auth.verification_link_sent' | t }}</b>
              <span>{{ 'auth.open_the_link_then_come_back' | t }}</span>
            </div>
            <div class="auth-footer">
              <a routerLink="/pending" class="link">{{ 'auth.i_opened_the_link' | t }}</a>
            </div>
          } @else {
            <form (ngSubmit)="verifyEmail()" class="auth-form">
              <div class="form-group">
                <label for="email-code" class="form-label">{{ 'auth.verify_email_code' | t }}</label>
                <app-code-input [value]="emailCode()" (valueChange)="emailCode.set($event)"
                                [disabled]="emailBusy()" [error]="!!deliveryMessage()"
                                [label]="'auth.verify_email_code' | t"></app-code-input>
                @if (devCode()) { <small class="dev">{{ 'auth.test_mode_code' | t }}: <b dir="ltr">{{ devCode() }}</b></small> }
              </div>
              <div class="form-actions">
                <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="emailBusy()" [disabled]="!emailCode()">
                  <span>{{ 'auth.confirm_code' | t }}</span>
                </app-button>
              </div>
            </form>
          }
          <button type="button" class="resend" [disabled]="resendLeft() > 0 || emailBusy()" (click)="resendEmail()">
            {{ resendLeft() > 0 ? ('auth.resend_in' | t) + ' ' + resendLeft() + 's' : (mode() === 'link' ? ('auth.resend_link' | t) : ('auth.resend_code' | t)) }}
          </button>
        } @else {
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="auth-form">
            @if (needs('name')) {
              <div class="form-group">
                <label for="name" class="form-label">{{ 'branding.agency_name' | t }}</label>
                <input id="name" type="text" formControlName="name" class="form-input" autocomplete="name" />
              </div>
            }
            @if (needs('whatsapp')) {
              <div class="form-group">
                <label for="whatsapp" class="form-label">{{ 'auth.whatsapp_number' | t }}</label>
                <input id="whatsapp" type="tel" formControlName="whatsapp" class="form-input" placeholder="+20…" autocomplete="tel" dir="ltr" />
                <small class="hint">{{ 'auth.phone_country_hint' | t }}</small>
              </div>
            }

            @if (needs('plan')) {
              <div class="form-group">
                @if (planChoices().length) {
                  <app-plan-cards [rows]="planChoices()" [selected]="form.controls.plan.value"
                                  [legend]="'auth.plan' | t" (pick)="form.controls.plan.setValue($event)"></app-plan-cards>
                } @else {
                  <p class="hint">{{ lang() === 'ar' ? 'بنجهّز الخطط والأسعار…' : 'Loading the plans and prices…' }}</p>
                }
              </div>
            }
            <div class="form-actions">
              <app-button type="submit" variant="primary" [fullWidth]="true" [loading]="isLoading()" >
                <span>{{ 'auth.finish_setup' | t }}</span>
              </app-button>
            </div>
          </form>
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
  
    /* Identity skin: burgundy / cream / gold, matching the landing page. */
    .auth-wrapper { background: #4a0e27; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .auth-card { background: #2a0817; border-color: rgba(246,233,220,.18); border-radius: 22px; color: #f6e9dc; }
    .title { color: #f6e9dc; font-family: Kufam, Almarai, system-ui, sans-serif; }
    .subtitle, .hint, .auth-footer { color: #d9c0b3; }
    .form-label { color: #f6e9dc; }
    .form-input { background: #4a0e27; border: 1.5px solid rgba(246,233,220,.28); color: #f6e9dc; border-radius: 12px; }
    .form-input:focus { border-color: #e9b44c; outline: none; }
    .link { color: #e9b44c; }
    .alert-error { background: rgba(255,122,107,.14); border-color: #ff7a6b; color: #ffb3a8; display: grid; gap: .5rem; }
    .wa-link { color: #e9b44c; font-weight: 700; text-decoration: underline; }
    .hint { margin: 0 0 .9rem; font-size: .82rem; color: #d9c0b3; }
    .alert-ok { background: rgba(233,180,76,.12); border-color: #e9b44c; color: #f6e9dc; }
    button[type='submit'] { background: #e9b44c; color: #4a0e27; border-color: #e9b44c; border-radius: 999px; font-weight: 800; }

  `]
})
export class CompleteProfileComponent {
  private readonly i18n = inject(I18nService);
  readonly lang = this.i18n.lang;

  toggleLang(): void { this.i18n.toggle(); }
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly verification = inject(VerificationService);

  readonly form = this.fb.group({
    name: [''],
    whatsapp: [''],
    plan: ['']
  });

  /** Only the details the account is still missing are shown, and only those are sent. */
  readonly gaps = signal<Array<'name' | 'whatsapp' | 'plan'>>(['name', 'whatsapp', 'plan']);

  needs(field: 'name' | 'whatsapp' | 'plan'): boolean {
    return this.gaps().includes(field);
  }
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly stage = signal<'form' | 'email' | 'waiting'>('form');

  readonly code = signal('');
  readonly devCode = signal<string | null>(null);
  readonly resendLeft = signal(0);

  readonly emailCode = signal('');
  /** True when the message that went out is a link, not a six-digit code. */
  readonly linkSent = signal(false);
  /** What the last send produced: a link to open, or a code to type. The screen follows this. */
  readonly mode = signal<'link' | 'code'>('code');
  /** Set when the code could not be delivered, so the screen never pretends one was sent. */
  readonly deliveryMessage = signal<string | null>(null);
  readonly contactUrl = DEMO_CONTACT_URL;
  private readonly plansService = inject(PlansService);

  /** Plan cards read the owner's catalogue; a price that is not there is never invented. */
  readonly planChoices = computed<PlanChoice[]>(() => {
    const lang = this.lang();
    return (this.plansService.catalog() ?? []).map((p) => ({
      key: p.key,
      name: lang === 'ar' ? p.label_ar : p.label_en,
      priceText: p.price_egp === null
        ? (lang === 'ar' ? 'سعر مخصص' : 'Custom price')
        : `${p.price_egp.toLocaleString('en-US')} ${lang === 'ar' ? 'ج.م في الشهر' : 'EGP / month'}`,
      noteText: p.workspaces === null ? undefined : (lang === 'ar' ? `${p.workspaces} مساحة عملاء` : `${p.workspaces} client workspaces`),
      badgeText: p.key === 'trial' ? (lang === 'ar' ? '3 أيام مجانًا' : '3 days free') : undefined,
    }));
  });
  readonly emailBusy = signal(false);

  constructor() {
    this.plansService.load();
    // No session after a Google sign-in means there is nothing to complete.
    if (!this.authService.isAuthenticated()) {
      this.router.navigate(['/login']);
      return;
    }

    // The exchange tells us which fields the account is missing. Without that
    // list (for example after a reload) every field is asked for once.
    const stored = this.authService.getProfileGaps();
    const known = ['name', 'whatsapp', 'plan'] as const;
    const gaps = known.filter((field) => stored.includes(field));
    this.gaps.set(gaps.length > 0 ? [...gaps] : [...known]);

    if (this.needs('name')) {
      this.form.controls.name.setValidators([Validators.required, Validators.minLength(2)]);
    }
    if (this.needs('whatsapp')) {
      this.form.controls.whatsapp.setValidators([Validators.required, Validators.pattern(/^\+?[0-9][0-9 -]{6,30}$/)]);
    }
    if (this.needs('plan')) {
      this.form.controls.plan.setValidators([Validators.required]);
    }
    this.form.updateValueAndValidity();
  }



  onSubmit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const { name, whatsapp, plan } = this.form.getRawValue();
    const payload: { name?: string; whatsapp?: string; plan?: string } = {};
    if (this.needs('name')) payload.name = (name ?? '').trim();
    if (this.needs('whatsapp')) payload.whatsapp = (whatsapp ?? '').trim();
    if (this.needs('plan')) payload.plan = plan ?? '';
    this.authService.completeProfile(payload).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const verification = res?.data?.email_verification;
        if (res?.data?.email_verified) {
          this.stage.set('waiting');
          return;
        }
        // A code screen is only honest when a code actually left the building.
        const delivered = verification?.delivery === 'sent' || verification?.delivery === 'test';
        this.deliveryMessage.set(delivered ? null : (verification?.error ?? (this.lang() === 'ar'
          ? 'ما قدرناش نبعت كود التحقق على بريدك. جرّب تبعته تاني أو كلّمنا على واتساب.'
          : 'We could not send the verification code to your email. Try again or contact us on WhatsApp.')));
        const linkMode = verification?.mode === 'link' || verification?.provider === 'firebase-link';
        this.mode.set(linkMode ? 'link' : 'code');
        this.linkSent.set(linkMode && delivered);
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
        this.deliveryMessage.set(null);
        const linkMode = (delivery as { mode?: string }).mode === 'link' || delivery.provider === 'firebase-link';
        this.mode.set(linkMode ? 'link' : 'code');
        this.linkSent.set(linkMode);
        this.devCode.set(delivery.test_code ?? null);
        this.startCountdown(delivery.resend_in ?? 60);
      },
      error: (err) => {
        this.emailBusy.set(false);
        const serverMode = err?.error?.error?.mode;
        if (serverMode === 'link' || serverMode === 'code') { this.mode.set(serverMode); }
        this.deliveryMessage.set(apiErrorMessage(err, this.lang() === 'ar'
          ? 'ما قدرناش نبعت الرسالة دلوقتي. جرّب تاني بعد شوية أو كلّمنا على واتساب.'
          : 'We could not send the message right now. Try again shortly or contact us on WhatsApp.'));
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
