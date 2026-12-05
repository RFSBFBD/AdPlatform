import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { VerificationService, apiErrorMessage } from '../../../core/services/verification.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { DEMO_CONTACT_URL } from '../../landing/landing.content';

export interface AccountStatus {
  name: string;
  email: string;
  status: string;
  plan: string | null;
  plan_status: string | null;
  whatsapp: string | null;
  whatsapp_verified: boolean;
  email_verified: boolean;
  current_period_end: string | null;
}

const PLAN_NAMES: Record<string, string> = {
  trial: 'Trial', starter: 'Starter', growth: 'Growth', agency: 'Agency', pro: 'Pro', enterprise: 'Enterprise',
};

/**
 * The waiting page after signup. It reads the account status with the limited
 * token the signup handed out, refreshes itself, and opens the platform as soon
 * as the owner approves the account.
 */
@Component({
  selector: 'app-pending',
  standalone: true,
  imports: [TPipe, CommonModule, RouterLink, ButtonComponent, BrandLogoComponent],
  template: `
    <div class="wrap">
      <div class="card">
        <div class="head">
          <app-brand-logo [size]="52"></app-brand-logo>
          <h1>{{ title() | t }}</h1>
          <p class="sub">{{ 'pending.subtitle' | t }}</p>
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
            <li [class.done]="st.whatsapp_verified">
              <span class="dot"></span>{{ st.whatsapp_verified ? ('pending.whatsapp_verified' | t) : ('pending.whatsapp_not_verified' | t) }}
            </li>
            <li [class.done]="st.email_verified">
              <span class="dot"></span>{{ st.email_verified ? ('pending.email_verified' | t) : ('pending.email_not_verified' | t) }}
            </li>
            <li [class.done]="st.status === 'active'">
              <span class="dot"></span>{{ st.status === 'active' ? ('pending.approved' | t) : ('pending.waiting_owner' | t) }}
            </li>
          </ul>

          @if (st.status === 'active') {
            <div class="ok">{{ 'pending.approved_body' | t }}</div>
            <app-button variant="primary" [fullWidth]="true" (click)="goToLogin()">
              <span>{{ 'pending.sign_in_now' | t }}</span>
            </app-button>
          } @else if (!st.email_verified) {
            <div class="emailbox">
              <p class="sub">{{ 'pending.email_code_body' | t }}</p>
              <div class="row">
                <input type="text" inputmode="numeric" maxlength="6" dir="ltr" [value]="code()"
                       (input)="code.set($any($event.target).value)" [placeholder]="'pending.code_placeholder' | t" />
                <app-button variant="primary" [loading]="busy()" [disabled]="!code()" (click)="verifyEmail()">
                  <span>{{ 'pending.confirm' | t }}</span>
                </app-button>
              </div>
              @if (devCode()) { <small class="dev">{{ 'pending.test_mode_code' | t }}: <b dir="ltr">{{ devCode() }}</b></small> }
              <button type="button" class="resend" [disabled]="busy()" (click)="resendEmail()">{{ 'pending.resend_code' | t }}</button>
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
    .wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1.5rem; background: var(--bg-app); }
    .card { width: 100%; max-width: 520px; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-xl); padding: 2.25rem 2rem; box-shadow: var(--shadow-lg); display: grid; gap: 1.25rem; }
    .head { display: grid; justify-items: center; text-align: center; gap: 0.6rem; }
    h1 { font-size: 1.4rem; font-weight: 700; color: var(--text-main); }
    .sub { font-size: 0.86rem; color: var(--text-muted); line-height: 1.6; margin: 0; }
    .err { background: var(--danger-bg); border: 1px solid var(--danger); color: var(--danger-text); border-radius: var(--radius-md); padding: 0.7rem 0.9rem; font-size: 0.85rem; }
    .ok { background: var(--success-bg, #ecfdf5); border: 1px solid var(--success, #10b981); color: var(--success-text, #047857); border-radius: var(--radius-md); padding: 0.8rem 1rem; font-size: 0.86rem; line-height: 1.6; }
    .facts { display: grid; gap: 0.5rem; margin: 0; }
    .facts > div { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.86rem; border-bottom: 1px dashed var(--border-subtle); padding-bottom: 0.4rem; }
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
    .whats { display: block; text-align: center; background: #25d366; color: #06301b; font-weight: 700; border-radius: var(--radius-md); padding: 0.65rem 1rem; text-decoration: none; font-size: 0.88rem; }
    .refresh { text-align: center; font-size: 0.76rem; color: var(--text-subtle); margin: 0; }
    .back { text-align: center; font-size: 0.82rem; color: var(--accent, #4f46e5); text-decoration: none; }
  `]
})
export class PendingComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly verification = inject(VerificationService);
  private readonly router = inject(Router);

  readonly status = signal<AccountStatus | null>(null);
  readonly error = signal<string | null>(null);
  readonly code = signal('');
  readonly busy = signal(false);
  readonly devCode = signal<string | null>(null);
  readonly contactUrl = DEMO_CONTACT_URL;

  private timer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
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
        next: (res) => { this.status.set(res.data); this.error.set(null); },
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
    this.verification.sendEmailCode().subscribe({
      next: (delivery) => { this.busy.set(false); this.devCode.set(delivery.test_code ?? null); },
      error: (err) => { this.busy.set(false); this.error.set(apiErrorMessage(err, this.i18n.t('pending.cannot_read_status'))); },
    });
  }

  goToLogin(): void {
    this.auth.clearPendingToken();
    this.router.navigate(['/login']);
  }
}
