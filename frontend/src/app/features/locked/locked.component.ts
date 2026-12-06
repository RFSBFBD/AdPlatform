import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { LandingHeaderComponent } from '../../shared/landing-header/landing-header.component';

/** Shown when the API refuses a locked account: what happened, and how to unlock it. */
@Component({
  selector: 'app-locked',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LandingHeaderComponent],
  template: `
    <app-landing-header [lang]="lang()" (toggleLang)="toggleLang()"></app-landing-header>
    <main class="wrap" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      <section class="card">
        <svg viewBox="0 0 120 120" width="56" height="56" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
        <h1>{{ lang() === 'ar' ? 'الحساب مقفول مؤقتًا' : 'This account is locked' }}</h1>
        <p class="sub">{{ reason() }}</p>
        <a class="btn primary" [href]="whatsapp()" target="_blank" rel="noopener">
          {{ lang() === 'ar' ? 'كلّمنا على واتساب لتفعيل الحساب' : 'Contact us on WhatsApp to activate the account' }}
        </a>
        <p class="num" dir="ltr">+20 105 537 0118</p>
        <a class="back" routerLink="/login" (click)="signOut()">{{ lang() === 'ar' ? 'تسجيل الدخول بحساب تاني' : 'Sign in with another account' }}</a>
      </section>
    </main>
  `,
  styles: [`
    .wrap { min-height: calc(100vh - 65px); display: grid; place-items: center; padding: 40px 16px; background: #4a0e27; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .card { width: 100%; max-width: 520px; display: grid; justify-items: center; gap: 16px; text-align: center; background: #2a0817; border: 1px solid rgba(246,233,220,.18); border-radius: 22px; padding: 34px 26px; color: #f6e9dc; }
    h1 { margin: 0; font-family: Kufam, Almarai, system-ui, sans-serif; font-size: 24px; color: #f6e9dc; }
    .sub { margin: 0; color: #d9c0b3; line-height: 1.8; font-size: 15px; }
    .btn { display: inline-flex; align-items: center; gap: 8px; padding: 13px 26px; border-radius: 99px; font-weight: 800; text-decoration: none; }
    .btn.primary { background: #e9b44c; color: #4a0e27; }
    .num { margin: -6px 0 0; color: #d9c0b3; font-weight: 700; letter-spacing: .04em; }
    .back { color: #e9b44c; font-size: 14px; text-decoration: underline; }
  `],
})
export class LockedComponent {
  private readonly i18n = inject(I18nService);
  private readonly lock = inject(LockService);
  private readonly auth = inject(AuthService);

  readonly lang = this.i18n.lang;
  readonly reason = computed(() => this.lock.state()?.message
    ?? (this.lang() === 'ar'
      ? 'التجربة المجانية انتهت أو الاشتراك مش نشط. كلّمنا على واتساب لتفعيل الحساب على خطة مدفوعة.'
      : 'The trial has ended or the plan is not active. Contact us on WhatsApp to activate the account on a paid plan.'));
  readonly whatsapp = computed(() => this.lock.state()?.whatsapp ?? 'https://wa.me/201055370118');

  toggleLang(): void { this.i18n.toggle(); }
  signOut(): void { this.lock.clear(); this.auth.logout(); }
}
