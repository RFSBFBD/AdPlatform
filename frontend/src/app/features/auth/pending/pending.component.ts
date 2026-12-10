import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { VerificationService, apiErrorMessage } from '../../../core/services/verification.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { LandingHeaderComponent } from '../../../shared/landing-header/landing-header.component';
import { CodeInputComponent } from '../../../shared/code-input/code-input.component';
import { DEMO_CONTACT_URL } from '../../landing/landing.content';
import { formatLocalDate } from '../../../core/i18n/local-date';
import { PlansService } from '../../../core/services/plans.service';

export interface AccountStatus {
  name: string;
  email: string;
  status: string;
  plan: string | null;
  plan_status: string | null;
  whatsapp: string | null;
  phone_verified: boolean;
  email_verified: boolean;
  /** Whether a code can actually reach the mailbox, straight from the API. */
  email_delivery?: { available: boolean; mode: 'email' | 'email-link' | 'test' | 'unavailable'; message?: string | null } | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  trial_used: boolean;
  trial_days: number;
  can_request_plan: boolean;
}

const PLAN_NAMES: Record<string, string> = {
  trial: 'ابدأ مجانًا', starter: 'Starter', growth: 'Growth', agency: 'Agency', pro: 'Pro', enterprise: 'Enterprise',
};

/**
 * The waiting page after signup. It reads the account status with the limited
 * token the signup handed out, refreshes itself, and opens the platform as soon
 * as the owner approves the account.
 */
@Component({
  selector: 'app-pending',
  standalone: true,
  imports: [TPipe, CommonModule, RouterLink, ButtonComponent, BrandLogoComponent, LandingHeaderComponent, CodeInputComponent],
  template: `
    <app-landing-header [lang]=\"lang()\" (toggleLang)=\"toggleLang()\"></app-landing-header>
    <div class="wrap">
      <div class="card">
        <div class="head">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h1>{{ title() | t }}</h1>
          @if (!emailDeliveryUnavailable()) {
            <p class="sub">{{ 'pending.subtitle' | t }}</p>
          }
        </div>

        @if (error()) { <div class="err" role="alert">{{ error() }}</div> }

        @if (status(); as st) {
          <dl class="facts">
            <div><dt>{{ 'pending.agency' | t }}</dt><dd>{{ st.name }}</dd></div>
            <div><dt>{{ 'pending.email' | t }}</dt><dd dir="ltr">{{ st.email }}</dd></div>
            <div><dt>{{ 'pending.plan' | t }}</dt><dd>{{ planName(st.plan) }}</dd></div>
            @if (st.whatsapp) { <div><dt>{{ 'pending.whatsapp' | t }}</dt><dd dir="ltr">{{ st.whatsapp }}</dd></div> }
          </dl>

          <ul class="checks">
            <li [class.done]="st.email_verified">
              <span class="dot"></span>{{ st.email_verified ? ('pending.email_verified' | t) : ('pending.email_not_verified' | t) }}
            </li>
            @if (st.status === 'active') {
              <li class="done"><span class="dot"></span>{{ 'pending.approved' | t }}</li>
            } @else if (st.email_verified) {
              <li><span class="dot"></span>{{ 'pending.waiting_activation' | t }}</li>
            }
          </ul>

          @if (st.can_request_plan) {
            <div class="planbox">
              <h2>{{ (st.plan_status === 'expired' ? 'pending.trial_expired_title' : 'pending.choose_plan') | t }}</h2>
              <p class="sub">{{ 'pending.trial_expired_subtitle' | t }}</p>
              @if (st.trial_ends_at && st.plan_status === 'expired') { <p class="sub">{{ formatLocalDate(st.trial_ends_at, lang()) }}</p> }
              <div class="row">
                <select [value]="chosenPlan()" (change)="chosenPlan.set($any($event.target).value)">
                  @for (p of paidPlans(); track p.key) { <option [value]="p.key">{{ planLabel(p) }}</option> }
                </select>
                <app-button variant="primary" [loading]="busy()" [disabled]="!chosenPlan()" (click)="requestPlan()">
                  <span>{{ 'pending.send_plan_request' | t }}</span>
                </app-button>
              </div>
              @if (planMsg()) { <div class="ok">{{ planMsg() }}</div> }
            </div>
          }

          @if (st.status === 'active') {
            <div class="ok">{{ 'pending.approved_body' | t }}</div>
            <app-button variant="primary" [fullWidth]="true" (click)="goToLogin()">
              <span>{{ 'pending.sign_in_now' | t }}</span>
            </app-button>
          } @else if (!st.email_verified && emailDeliveryUnavailable()) {
            <div class="emailbox">
              <p class="sub">{{ 'pending.email_unavailable_body' | t }}</p>
              <p class="hint">{{ 'pending.email_unavailable_hint' | t }}</p>
            </div>
          } @else if (!st.email_verified) {
            <div class="emailbox">
              <p class="sub">{{ (codeSentNow() ? (linkSent() ? 'pending.email_link_body' : 'pending.email_code_body') : 'pending.email_code_body_idle') | t }}</p>
              <p class="hint">{{ lang() === 'ar' ? 'لو مش لاقي الرسالة، شوف مجلد الرسائل غير المرغوب فيها (Spam) أو All Mail.' : 'If you cannot find the email, check your spam folder or All Mail.' }}</p>
              @if (!linkSent()) {
                <app-code-input [value]="code()" (valueChange)="code.set($event)" [disabled]="busy()"
                                [label]="'pending.code_placeholder' | t"></app-code-input>
                <div class="row">
                  <app-button variant="primary" [loading]="busy()" [disabled]="!code()" (click)="verifyEmail()">
                    <span>{{ 'pending.confirm' | t }}</span>
                  </app-button>
                </div>
              }
              @if (devCode()) { <small class="dev">{{ 'pending.test_mode_code' | t }}: <b dir="ltr">{{ devCode() }}</b></small> }
              <button type="button" class="resend" [disabled]="busy() || resendLeft() > 0" (click)="resendEmail()">
                {{ resendLeft() > 0 ? ('auth.resend_in' | t) + ' ' + resendLeft() + 's' : ('pending.resend_code' | t) }}
              </button>
            </div>
          }

          <a class="whats" [href]="contactUrl" target="_blank" rel="noopener">{{ 'pending.chat_on_whatsapp' | t }}</a>
          <p class="refresh">{{ 'pending.refresh_note' | t }}</p>
        } @else if (!error()) {
          <p class="sub">{{ 'pending.loading' | t }}</p>
        }

        <a routerLink="/login" class="back">{{ 'pending.back_to_sign_in' | t }}</a>
      </div>
    </div>
  `,
  styles: [`
    .wrap { min-height: calc(100vh - 65px); display: flex; align-items: center; justify-content: center; padding: 1.5rem; background: var(--bg-app); }
    .card { width: 100%; max-width: 520px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.25rem 2rem; box-shadow: var(--shadow-lg); display: grid; gap: 1.25rem; }
    .head { display: grid; justify-items: center; text-align: center; gap: 0.6rem; }
    h1 { font-size: 1.4rem; font-weight: 700; color: var(--text-main); }
    .sub { font-size: 0.86rem; color: var(--text-muted); line-height: 1.6; margin: 0; }
    .err { background: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); border-radius: var(--radius-md); padding: 0.7rem 0.9rem; font-size: 0.85rem; }
    .ok { background: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); border-radius: var(--radius-md); padding: 0.8rem 1rem; font-size: 0.86rem; line-height: 1.6; }
    .facts { display: grid; gap: 0.5rem; margin: 0; }
    .facts > div { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.86rem; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.4rem; }
    dt { color: var(--text-muted); }
    dd { margin: 0; color: var(--text-main); font-weight: 600; }
    .checks { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.55rem; }
    .checks li { display: flex; align-items: center; gap: 0.6rem; font-size: 0.86rem; color: var(--text-muted); }
    .checks li.done { color: var(--text-main); }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--border-subtle); flex: none; }
    .checks li.done .dot { background: #10b981; }
    .emailbox { display: grid; gap: 0.5rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.9rem; }
    .row { display: flex; gap: 0.5rem; }
    .row input { flex: 1; padding: 0.6rem 0.8rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-app); color: var(--text-main); letter-spacing: 3px; }
    .resend { background: none; border: 0; color: var(--text-muted); font-size: 0.78rem; text-decoration: underline; cursor: pointer; padding: 0; justify-self: start; }
    .dev { color: var(--accent, #4f46e5); font-size: 0.78rem; }
    .whats { display: block; text-align: center; background: #e9b44c; color: #4a0e27; font-weight: 700; border-radius: var(--radius-md); padding: 0.65rem 1rem; text-decoration: none; font-size: 0.88rem; }
    .refresh { text-align: center; font-size: 0.76rem; color: var(--text-subtle); margin: 0; }
    .planbox { display: grid; gap: 0.55rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.9rem; }
    .planbox h2 { font-size: 0.98rem; font-weight: 700; margin: 0; color: var(--text-main); }
    .planbox select { flex: 1; padding: 0.6rem 0.8rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-app); color: var(--text-main); font: inherit; }
    .back { text-align: center; font-size: 0.82rem; color: var(--accent, #4f46e5); text-decoration: none; }
  
    /* Identity skin: burgundy / cream / gold, matching the landing page. */
    .wrap { background: #4a0e27; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .card { background: #2a0817; border-color: rgba(246,233,220,.18); border-radius: 22px; color: #f6e9dc; }
    .head { color: #f6e9dc; font-family: Kufam, Almarai, system-ui, sans-serif; }
    h1 { color: #f6e9dc; }
    .sub { color: #d9c0b3; }
    .hint { margin: 0 0 .6rem; font-size: .78rem; color: #d9c0b3; opacity: .9; }
    .emailbox, .planbox, .facts { background: #4a0e27; border-color: rgba(246,233,220,.2); color: #f6e9dc; }
    .dot { background: rgba(246,233,220,.3); }
    .checks li { color: #d9c0b3; }
    .checks li.done { color: #f6e9dc; }
    .facts dd { color: #f6e9dc; }
    .ok { background: rgba(233,180,76,.12); border-color: #e9b44c; color: #f6e9dc; }
    .err { background: rgba(255,122,107,.14); border-color: #ff7a6b; color: #ffb3a8; }
    .back, .refresh, .resend { color: #e9b44c; }
    button[type='submit'] { background: #e9b44c; color: #4a0e27; border-color: #e9b44c; border-radius: 999px; font-weight: 800; }

  `]
})
export class PendingComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  readonly lang = this.i18n.lang;
  /** Trial end date in the page language, not the app's default en-US. */
  readonly formatLocalDate = formatLocalDate;

  toggleLang(): void { this.i18n.toggle(); }
  private readonly auth = inject(AuthService);
  private readonly verification = inject(VerificationService);
  private readonly router = inject(Router);
  private readonly plansService = inject(PlansService);

  readonly status = signal<AccountStatus | null>(null);
  readonly error = signal<string | null>(null);
  readonly code = signal('');
  readonly resendLeft = signal(0);
  private resendTimer: ReturnType<typeof setInterval> | null = null;
  readonly busy = signal(false);
  readonly devCode = signal<string | null>(null);
  /** Set when this session's own send came back as a link rather than a code. */
  private readonly linkSentNow = signal(false);
  /**
   * True when the message that went out is a link, not a six-digit code. The
   * delivery mode the API reports decides it from the first paint, so a page that
   * is waiting on a link never shows six empty code boxes.
   */
  readonly linkSent = computed(() => this.linkSentNow() || this.status()?.email_delivery?.mode === 'email-link');
  /** True only after a send this session really left, so the page never claims a code it did not send. */
  readonly codeSentNow = signal(false);
  /** Set when a send attempt failed, so the page says so instead of showing an empty code box. */
  readonly deliveryFailed = signal<string | null>(null);
  readonly contactUrl = DEMO_CONTACT_URL;
  readonly chosenPlan = signal<string>('');
  readonly planMsg = signal<string | null>(null);

  /** The mailbox cannot be reached right now: state it, with a next step, instead of a dead code box. */
  readonly emailDeliveryUnavailable = computed(
    () => this.status()?.email_delivery?.available === false || this.deliveryFailed() !== null,
  );

  /** Paid plans only: the free trial is never the answer to "choose a plan". */
  readonly paidPlans = computed(() => (this.plansService.catalog() ?? []).filter((p) => p.key !== 'trial'));

  private timer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.plansService.load();
    this.load();
    this.timer = setInterval(() => this.load(), 20000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  title(): string {
    const st = this.status();
    if (!st) return 'pending.title';
    return st.status === 'active' ? 'pending.title_approved' : 'pending.title';
  }

  planLabel(p: { key: string; label_ar: string; label_en: string }): string {
    return this.i18n.lang() === 'ar' ? (p.label_ar || p.key) : (p.label_en || p.key);
  }

  /** Sends the chosen paid plan; the account stays pending until the owner approves it. */
  requestPlan(): void {
    const plan = this.chosenPlan();
    if (!plan) return;
    const token = this.token();
    if (!token) { this.error.set(this.i18n.t('pending.no_session')); return; }
    this.busy.set(true);
    this.planMsg.set(null);
    this.http
      .post<{ success: boolean }>('/api/v1/auth/plan-request', { plan }, { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) })
      .subscribe({
        next: () => { this.busy.set(false); this.planMsg.set(this.i18n.t('pending.plan_requested')); this.load(); },
        error: (err) => { this.busy.set(false); this.error.set(apiErrorMessage(err, this.i18n.t('pending.plan_request_failed'))); },
      });
  }

  planName(plan: string | null): string {
    return plan ? (PLAN_NAMES[plan] ?? plan) : '—';
  }

  private token(): string | null {
    return this.auth.readPendingToken() || this.auth.token();
  }

  load(): void {
    const token = this.token();
    if (!token) {
      this.error.set(this.i18n.t('pending.no_session'));
      return;
    }
    this.http
      .get<{ success: boolean; data: AccountStatus }>('/api/v1/auth/status', {
        headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
      })
      .subscribe({
        next: (res) => {
        this.status.set(res.data);
        this.error.set(null);
        if (!this.chosenPlan()) {
          const first = this.paidPlans()[0]?.key ?? '';
          if (first) this.chosenPlan.set(first);
        }
      },
        error: (err) => this.error.set(apiErrorMessage(err, this.i18n.t('pending.cannot_read_status'))),
      });
  }

  verifyEmail(): void {
    if (!this.code()) return;
    this.busy.set(true);
    this.verification.verifyEmailCode(this.code()).subscribe({
      next: () => { this.busy.set(false); this.devCode.set(null); this.load(); },
      error: (err) => { this.busy.set(false); this.error.set(apiErrorMessage(err, this.i18n.t('pending.code_not_correct'))); },
    });
  }

  resendEmail(): void {
    this.busy.set(true);
    this.error.set(null);
    this.verification.sendEmailCode().subscribe({
      next: (delivery) => {
        this.busy.set(false);
        this.deliveryFailed.set(null);
        this.codeSentNow.set(delivery.delivery === 'sent' || delivery.delivery === 'test');
        this.linkSentNow.set(delivery.provider === 'firebase-link');
        this.devCode.set(delivery.test_code ?? null);
        this.startResendCountdown(delivery.resend_in ?? 60);
      },
      error: (err) => {
        this.busy.set(false);
        this.codeSentNow.set(false);
        this.deliveryFailed.set(apiErrorMessage(err, this.i18n.t('pending.delivery_failed_retry')));
        this.error.set(null);
      },
    });
  }

  private startResendCountdown(seconds: number): void {
    if (this.resendTimer) clearInterval(this.resendTimer);
    this.resendLeft.set(Math.max(0, Math.floor(seconds)));
    this.resendTimer = setInterval(() => {
      const next = this.resendLeft() - 1;
      this.resendLeft.set(Math.max(0, next));
      if (next <= 0 && this.resendTimer) { clearInterval(this.resendTimer); this.resendTimer = null; }
    }, 1000);
  }

  goToLogin(): void {
    this.auth.clearPendingToken();
    this.router.navigate(['/login']);
  }
}
