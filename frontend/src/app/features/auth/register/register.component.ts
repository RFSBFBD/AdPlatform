import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { VerificationService, apiErrorMessage } from '../../../core/services/verification.service';
import { PlansService } from '../../../core/services/plans.service';
import { HttpClient } from '@angular/common/http';
import { COPY, CURRENCY, DEMO_CONTACT_URL, Lang, PLANS } from '../../landing/landing.content';

type RegisterCopy = {
  dir: 'ltr' | 'rtl'; title: string; sub: string; name: string; email: string; password: string;
  confirm: string; whatsapp: string; whatsappHint: string; planLabel: string; perMonth: string; custom: string;
  submit: string; haveAccount: string; signIn: string; back: string; switchTo: string;
  successTitle: string; successBody: string; successWhats: string; errRequired: string; errEmail: string;
  errPassword: string; errConfirm: string; errWhats: string; errGeneric: string; errEmailTaken: string; workspaces: string;
  sendCode: string; sending: string; verifyCode: string; checking: string; codePlaceholder: string;
  verifiedBadge: string; testMode: string; resend: string; resendIn: string; verifyFirst: string; codeWrong: string;
  discountLabel: string; discountPlaceholder: string; discountApplied: string; finalPrice: string; allPlans: string;
};

const R_COPY: Record<Lang, RegisterCopy> = {
  ar: {
    dir: 'rtl', title: 'أنشئ حساب وكالتك', sub: 'سجّل واختر خطتك. حسابك يبقى قيد الانتظار حتى نتواصل معك على واتساب ويتم الاشتراك.',
    name: 'اسم الوكالة', email: 'البريد الإلكتروني للعمل', password: 'كلمة المرور', confirm: 'تأكيد كلمة المرور',
    whatsapp: 'رقم الواتساب', whatsappHint: 'نتواصل معك عليه لتفعيل الحساب. اكتبه بالصيغة الدولية.',
    planLabel: 'اختر خطتك', perMonth: 'ج.م في الشهر', custom: 'سعر مخصص', submit: 'إرسال الطلب',
    haveAccount: 'عندك حساب بالفعل؟', signIn: 'تسجيل الدخول', back: 'العودة للصفحة الرئيسية', switchTo: 'English',
    successTitle: 'تم استلام طلبك', successBody: 'حسابك الآن قيد الانتظار. سنتواصل معك على واتساب لإتمام الاشتراك وتفعيل الحساب.',
    successWhats: 'تواصل معنا على واتساب', errRequired: 'هذا الحقل مطلوب.', errEmail: 'اكتب بريدًا إلكترونيًا صحيحًا.',
    errPassword: 'كلمة المرور 8 أحرف على الأقل.', errConfirm: 'كلمتا المرور غير متطابقتين.', errWhats: 'اكتب رقم واتساب صحيحًا.',
    errGeneric: 'تعذّر إرسال الطلب. حاول مرة أخرى.', errEmailTaken: 'هذا البريد مسجل بالفعل. جرّب تسجيل الدخول.', workspaces: 'مساحات عملاء',
    sendCode: 'أرسل كود التحقق', sending: 'جارٍ الإرسال…', verifyCode: 'تأكيد الكود', checking: 'جارٍ التحقق…',
    codePlaceholder: 'الكود المكوّن من 6 أرقام', verifiedBadge: 'رقم الواتساب مؤكد ✓', testMode: 'وضع اختبار — الكود',
    resend: 'أرسل كود جديد', resendIn: 'أعد الإرسال بعد', verifyFirst: 'أكد رقم الواتساب بكود التحقق قبل إرسال الطلب.',
    codeWrong: 'الكود غير صحيح. راجع الرسالة وحاول مرة أخرى.',
    discountLabel: 'كود خصم (اختياري)', discountPlaceholder: 'اكتب الكود', discountApplied: 'الخصم مطبّق',
    finalPrice: 'السعر بعد الخصم', allPlans: 'شوف كل الخطط والمقارنة',
  },
  en: {
    dir: 'ltr', title: 'Create your agency account', sub: 'Sign up and pick your plan. Your account stays pending until we reach you on WhatsApp and the subscription is done.',
    name: 'Agency name', email: 'Work email', password: 'Password', confirm: 'Confirm password',
    whatsapp: 'WhatsApp number', whatsappHint: 'We contact you on it to activate the account. Use the international format.',
    planLabel: 'Choose your plan', perMonth: 'EGP per month', custom: 'Custom price', submit: 'Send request',
    haveAccount: 'Already have an account?', signIn: 'Sign in', back: 'Back to the landing page', switchTo: 'العربية',
    successTitle: 'Request received', successBody: 'Your account is now pending. We will contact you on WhatsApp to complete the subscription and activate it.',
    successWhats: 'Chat with us on WhatsApp', errRequired: 'This field is required.', errEmail: 'Enter a valid email address.',
    errPassword: 'Password must be at least 8 characters.', errConfirm: 'Passwords do not match.', errWhats: 'Enter a valid WhatsApp number.',
    errGeneric: 'Could not send the request. Try again.', errEmailTaken: 'This email is already registered. Try signing in.', workspaces: 'client workspaces',
    sendCode: 'Send verification code', sending: 'Sending…', verifyCode: 'Confirm code', checking: 'Checking…',
    codePlaceholder: 'The 6-digit code', verifiedBadge: 'WhatsApp number confirmed ✓', testMode: 'Test mode — code',
    resend: 'Send a new code', resendIn: 'Resend in', verifyFirst: 'Confirm the WhatsApp number with the code before sending the request.',
    codeWrong: 'That code is not correct. Check the message and try again.',
    discountLabel: 'Discount code (optional)', discountPlaceholder: 'Enter the code', discountApplied: 'Discount applied',
    finalPrice: 'Price after discount', allPlans: 'See every plan and the comparison',
  },
};

/** Public self-signup: creates a pending agency account. The owner activates it after payment on WhatsApp. */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="page" [attr.lang]="lang()" [attr.dir]="t().dir">
      <header class="bar">
        <a routerLink="/" class="home">قرارات</a>
        <button type="button" class="langsw" (click)="toggleLang()">{{ t().switchTo }}</button>
      </header>

      <main class="wrap">
        @if (done()) {
          <section class="card done">
            <h1>{{ t().successTitle }}</h1>
            <p>{{ t().successBody }}</p>
            <a class="btn primary" [href]="whatsUrl" target="_blank" rel="noopener">{{ t().successWhats }}</a>
            <a routerLink="/" class="btn">{{ t().back }}</a>
          </section>
        } @else {
          <section class="card">
            <h1>{{ t().title }}</h1>
            <p class="sub">{{ t().sub }}</p>

            @if (errorMessage()) { <div class="alert" role="alert">{{ errorMessage() }}</div> }

            <form [formGroup]="form" (ngSubmit)="onSubmit()">
              <label class="f"><span>{{ t().name }}</span>
                <input type="text" formControlName="name" autocomplete="organization" />
                @if (invalid('name')) { <em>{{ t().errRequired }}</em> }
              </label>
              <label class="f"><span>{{ t().email }}</span>
                <input type="email" formControlName="email" autocomplete="email" dir="ltr" />
                @if (invalid('email')) { <em>{{ t().errEmail }}</em> }
              </label>
              <label class="f"><span>{{ t().password }}</span>
                <input type="password" formControlName="password" autocomplete="new-password" dir="ltr" />
                @if (invalid('password')) { <em>{{ t().errPassword }}</em> }
              </label>
              <label class="f"><span>{{ t().confirm }}</span>
                <input type="password" formControlName="confirm" autocomplete="new-password" dir="ltr" />
                @if (invalid('confirm')) { <em>{{ t().errConfirm }}</em> }
              </label>
              <label class="f"><span>{{ t().whatsapp }}</span>
                <input type="tel" formControlName="whatsapp" autocomplete="tel" dir="ltr" placeholder="+2010..." />
                <small>{{ t().whatsappHint }}</small>
                @if (invalid('whatsapp')) { <em>{{ t().errWhats }}</em> }
              </label>

              @if (verifiedToken()) {
                <p class="ok">{{ t().verifiedBadge }}</p>
              } @else {
                <div class="otp">
                  @if (!codeSent()) {
                    <button type="button" class="btn" [disabled]="codeBusy() || form.controls.whatsapp.invalid" (click)="sendCode()">
                      {{ codeBusy() ? t().sending : t().sendCode }}
                    </button>
                  } @else {
                    <div class="otprow">
                      <input type="text" formControlName="code" inputmode="numeric" maxlength="6" dir="ltr" [placeholder]="t().codePlaceholder" />
                      <button type="button" class="btn primary" [disabled]="verifyBusy() || !form.controls.code.value" (click)="verifyCode()">
                        {{ verifyBusy() ? t().checking : t().verifyCode }}
                      </button>
                    </div>
                    <button type="button" class="linkbtn" [disabled]="resendLeft() > 0 || codeBusy()" (click)="sendCode()">
                      {{ resendLeft() > 0 ? (t().resendIn + ' ' + resendLeft() + 's') : t().resend }}
                    </button>
                  }
                  @if (otpError()) { <em>{{ otpError() }}</em> }
                  @if (devCode()) { <small class="dev">{{ t().testMode }}: <b dir="ltr">{{ devCode() }}</b></small> }
                </div>
              }

              <fieldset class="plans">
                <legend>{{ t().planLabel }}</legend>
                @for (p of plans; track p.key; let i = $index) {
                  <label class="plan" [class.on]="form.controls.plan.value === p.key">
                    <input type="radio" formControlName="plan" [value]="p.key" />
                    <b>{{ planNames()[i] }}</b>
                    <span class="price">
                      @if (p.monthly !== null) { {{ p.monthly | number }} {{ t().perMonth }} } @else { {{ t().custom }} }
                    </span>
                    @if (p.workspaces !== null) { <span class="ws">{{ p.workspaces }} {{ t().workspaces }}</span> }
                  </label>
                }
              </fieldset>
              <a class="allplans" routerLink="/plans">{{ t().allPlans }}</a>

              <label class="f"><span>{{ t().discountLabel }}</span>
                <input type="text" formControlName="discount" dir="ltr" [placeholder]="t().discountPlaceholder" (blur)="checkDiscount()" />
                @if (discountPercent()) { <small class="discok">✓ {{ t().discountApplied }} (-{{ discountPercent() }}%)</small> }
                @if (discountMsg()) { <em>{{ discountMsg() }}</em> }
              </label>
              @if (finalPrice() !== null) {
                <p class="final">{{ t().finalPrice }}: <b>{{ finalPrice() | number }} {{ cur }}</b></p>
              }

              <button type="submit" class="btn primary wide" [disabled]="form.invalid || busy() || !verifiedToken()">{{ t().submit }}</button>
            </form>

            <button type="button" class="btn wide google" [disabled]="busy()" (click)="signUpWithGoogle()">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45c-.28 1.48-1.12 2.73-2.39 3.57v2.97h3.87c2.26-2.09 3.57-5.16 3.57-8.73z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-2.97c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.06C3.26 21.3 7.31 24 12 24z"/>
                <path fill="#FBBC05" d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.63H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.37l3.98-3.06z"/>
                <path fill="#EA4335" d="M12 4.73c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.63l3.98 3.06C6.22 6.84 8.87 4.73 12 4.73z"/>
              </svg>
              <span>{{ lang() === 'ar' ? 'التسجيل بحساب جوجل' : 'Sign up with Google' }}</span>
            </button>

            <p class="alt">{{ t().haveAccount }} <a routerLink="/login">{{ t().signIn }}</a></p>
          </section>
        }
      </main>
    </div>
  `,
  styles: [`
    $bg: #4a0e27; $deep: #2a0817; $cream: #f6e9dc; $gold: #e9b44c; $coral: #ff7a6b; $mut: #d9c0b3;
    .page { background: $bg; color: $cream; min-height: 100vh; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; line-height: 1.7; }
    .page[lang='en'] { font-family: Syne, 'Segoe UI', system-ui, sans-serif; }
    a { color: inherit; }
    .bar { display: flex; justify-content: space-between; align-items: center; padding: 14px 5vw; border-bottom: 1px solid rgba(246,233,220,.14); }
    .home { font-family: Kufam, Almarai; font-weight: 800; font-size: 20px; text-decoration: none; color: $gold; }
    .langsw { background: none; border: 0; color: $mut; cursor: pointer; font: inherit; &:hover { color: $cream; } }
    .wrap { display: flex; justify-content: center; padding: 40px 16px 80px; }
    .card { width: 100%; max-width: 560px; background: $deep; border: 1px solid rgba(246,233,220,.18); border-radius: 14px; padding: 32px 28px; }
    h1 { font-family: Kufam, Almarai; font-size: 26px; margin: 0 0 8px; }
    .page[lang='en'] h1 { font-family: Syne; }
    .sub { color: $mut; margin: 0 0 20px; font-size: 15px; }
    .alert { background: rgba(255,122,107,.14); border: 1px solid $coral; color: $coral; border-radius: 10px; padding: 10px 14px; margin-bottom: 16px; font-size: 14px; }
    form { display: grid; gap: 14px; }
    .f { display: grid; gap: 6px; span { font-weight: 700; font-size: 14px; } small { color: $mut; } em { color: $coral; font-style: normal; font-size: 13px; } }
    input[type='text'], input[type='email'], input[type='password'], input[type='tel'] {
      background: $bg; border: 1.5px solid rgba(246,233,220,.3); color: $cream; border-radius: 10px; padding: 11px 14px; font: inherit;
      &:focus { outline: none; border-color: $gold; } }
    .plans { border: 0; padding: 0; margin: 6px 0 0; display: grid; gap: 10px; legend { font-weight: 700; font-size: 14px; margin-bottom: 8px; } }
    .plan { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; align-items: baseline; border: 1.5px solid rgba(246,233,220,.25); border-radius: 12px; padding: 12px 16px; cursor: pointer;
      input { position: absolute; opacity: 0; pointer-events: none; }
      b { font-family: Kufam, Almarai; font-size: 17px; } .price { color: $gold; font-weight: 700; font-size: 14px; } .ws { grid-column: 1 / -1; color: $mut; font-size: 13px; }
      &.on { border-color: $gold; background: rgba(233,180,76,.1); } }
    .btn { display: inline-flex; justify-content: center; align-items: center; gap: 8px; padding: 12px 24px; border-radius: 99px; border: 2px solid rgba(246,233,220,.4); background: transparent; color: $cream; font-weight: 800; cursor: pointer; font-size: 15px; text-decoration: none; font-family: Kufam, Almarai;
      &.primary { background: $gold; color: $bg; border-color: $gold; } &.wide { width: 100%; } &[disabled] { opacity: .5; cursor: default; } }
    .alt { margin: 18px 0 0; text-align: center; color: $mut; font-size: 14px; a { color: $gold; } }
    .google { margin-top: 14px; background: #fff; color: #1f2937; border-color: #fff; border-radius: 99px; font-weight: 700; }
    .google:hover { background: #f3f4f6; }
    .done { text-align: center; display: grid; gap: 14px; justify-items: center; }
    .ok { color: #7bd88f; font-weight: 700; font-size: 14px; margin: 0; }
    .otp { display: grid; gap: 8px; em { color: $coral; font-style: normal; font-size: 13px; } }
    .otprow { display: flex; gap: 8px; input { flex: 1; } }
    .otp input { background: rgba(246,233,220,.06); border: 1px solid rgba(246,233,220,.3); border-radius: 10px; padding: 10px 12px; color: $cream; font: inherit; letter-spacing: 3px; }
    .linkbtn { background: none; border: 0; color: $mut; text-decoration: underline; cursor: pointer; font: inherit; font-size: 13px; padding: 0; text-align: start; &[disabled] { opacity: .6; cursor: default; } }
    .dev { color: $gold; font-size: 13px; }
    .discok { color: #7bd88f; font-weight: 700; }
    .final { margin: 0; font-size: 14px; color: $mut; b { color: $gold; font-size: 18px; } }
    .allplans { color: $gold; font-size: 13px; text-decoration: underline; }
  `]
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly verification = inject(VerificationService);
  private readonly plansService = inject(PlansService);

  readonly lang = signal<Lang>((localStorage.getItem('q-lang') as Lang) === 'en' ? 'en' : 'ar');
  readonly t = computed(() => R_COPY[this.lang()]);
  readonly plans = PLANS;
  readonly planNames = computed(() => COPY[this.lang()].plans.map((p) => p.name));
  readonly whatsUrl = DEMO_CONTACT_URL;
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly codeSent = signal(false);
  readonly codeBusy = signal(false);
  readonly verifyBusy = signal(false);
  readonly verifiedToken = signal<string | null>(null);
  readonly otpError = signal<string | null>(null);
  readonly devCode = signal<string | null>(null);
  readonly resendLeft = signal(0);
  readonly discountPercent = signal<number | null>(null);
  readonly discountMsg = signal<string | null>(null);
  readonly cur = CURRENCY[this.lang()];

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
    whatsapp: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9\s\-]{6,30}$/)]],
    code: [''],
    discount: [''],
    plan: ['starter', Validators.required],
  });

  constructor() {
    this.plansService.load();
    const plan = this.route.snapshot.queryParamMap.get('plan');
    if (plan && PLANS.some((p) => p.key === plan)) {
      this.form.controls.plan.setValue(plan);
    }
  }

  signUpWithGoogle(): void {
    this.errorMessage.set(null);
    this.authService.googleConsentUrl().subscribe({
      next: (url) => { window.location.href = url; },
      error: (err) => {
        this.errorMessage.set(err?.status === 503
          ? (this.lang() === 'ar' ? 'التسجيل بجوجل غير متاح حالياً. استخدم البريد وكلمة المرور.' : 'Google sign-up is not set up yet. Use email and password.')
          : (this.lang() === 'ar' ? 'تعذر بدء التسجيل بجوجل. حاول مرة أخرى.' : 'Could not start Google sign-up. Please try again.'));
      }
    });
  }

  toggleLang(): void {
    const next: Lang = this.lang() === 'ar' ? 'en' : 'ar';
    localStorage.setItem('q-lang', next);
    this.lang.set(next);
  }

  invalid(field: 'name' | 'email' | 'password' | 'confirm' | 'whatsapp'): boolean {
    const c = this.form.get(field);
    if (field === 'confirm' && c?.touched && this.form.controls.password.value !== c.value) return true;
    return !!c && c.invalid && (c.dirty || c.touched);
  }

  /** The chosen plan's price from the catalogue, with the discount applied when a code checks out. */
  readonly finalPrice = computed(() => {
    const percent = this.discountPercent();
    const rows = this.plansService.catalog();
    const plan = rows?.find((r) => r.key === this.form.controls.plan.value);
    const price = plan?.price_egp ?? null;
    if (price === null || percent === null) return null;
    return Math.round(price * (100 - percent)) / 100;
  });

  checkDiscount(): void {
    const code = (this.form.controls.discount.value || '').trim();
    this.discountPercent.set(null);
    this.discountMsg.set(null);
    if (!code) return;
    this.plansService.checkDiscount(code, this.form.controls.plan.value).subscribe({
      next: (res) => {
        if (res.valid) {
          this.discountPercent.set(res.percent);
        } else {
          this.discountMsg.set(res.reason || this.t().errGeneric);
        }
      },
      error: () => this.discountMsg.set(this.t().errGeneric),
    });
  }

  sendCode(): void {
    const phone = this.form.controls.whatsapp.value.trim();
    if (!phone) { this.form.controls.whatsapp.markAsTouched(); return; }
    this.codeBusy.set(true);
    this.otpError.set(null);
    this.verification.sendWhatsappCode(phone).subscribe({
      next: (delivery) => {
        this.codeBusy.set(false);
        this.codeSent.set(true);
        this.devCode.set(delivery.test_code ?? null);
        this.startResendCountdown(delivery.resend_in ?? 60);
        if (delivery.delivery === 'manual') {
          this.otpError.set(this.lang() === 'ar'
            ? 'الكود اتسجل عند مسؤول المنصة وهو هيبعته لك على واتساب. استنى الرسالة ثم اكتب الكود.'
            : 'The code was filed for the platform owner, who will send it to you on WhatsApp. Wait for it, then enter it here.');
        }
      },
      error: (err) => {
        this.codeBusy.set(false);
        this.otpError.set(apiErrorMessage(err, this.t().errGeneric));
      },
    });
  }

  verifyCode(): void {
    const phone = this.form.controls.whatsapp.value.trim();
    const code = (this.form.controls.code.value || '').trim();
    if (!code) return;
    this.verifyBusy.set(true);
    this.otpError.set(null);
    this.verification.verifyWhatsappCode(phone, code).subscribe({
      next: (res) => {
        this.verifyBusy.set(false);
        this.verifiedToken.set(res.verification_token);
        this.devCode.set(null);
      },
      error: (err) => {
        this.verifyBusy.set(false);
        this.otpError.set(apiErrorMessage(err, this.t().codeWrong));
      },
    });
  }

  private startResendCountdown(seconds: number): void {
    this.resendLeft.set(seconds);
    const timer = setInterval(() => {
      const next = this.resendLeft() - 1;
      this.resendLeft.set(next > 0 ? next : 0);
      if (next <= 0) clearInterval(timer);
    }, 1000);
  }

  onSubmit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (!this.verifiedToken()) { this.otpError.set(this.t().verifyFirst); return; }
    if (this.form.controls.password.value !== this.form.controls.confirm.value) {
      this.form.controls.confirm.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    this.http.post('/api/v1/auth/register', {
      name: v.name, email: v.email, password: v.password, password_confirmation: v.confirm,
      whatsapp: v.whatsapp, phone_token: this.verifiedToken(), plan: v.plan,
      discount_code: v.discount || undefined,
    }).subscribe({
      next: () => { this.busy.set(false); this.done.set(true); },
      error: (err) => {
        this.busy.set(false);
        const emailTaken = err?.status === 422 && !!err?.error?.errors?.email;
        this.errorMessage.set(emailTaken ? this.t().errEmailTaken : this.t().errGeneric);
      },
    });
  }
}
