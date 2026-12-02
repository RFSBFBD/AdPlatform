import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { COPY, CURRENCY, DEMO_CONTACT_URL, Lang, PLANS } from '../../landing/landing.content';

type RegisterCopy = {
  dir: 'ltr' | 'rtl'; title: string; sub: string; name: string; email: string; password: string;
  confirm: string; whatsapp: string; whatsappHint: string; planLabel: string; perMonth: string; custom: string;
  submit: string; haveAccount: string; signIn: string; back: string; switchTo: string;
  successTitle: string; successBody: string; successWhats: string; errRequired: string; errEmail: string;
  errPassword: string; errConfirm: string; errWhats: string; errGeneric: string; errEmailTaken: string; workspaces: string;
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

              <button type="submit" class="btn primary wide" [disabled]="form.invalid || busy()">{{ t().submit }}</button>
            </form>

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
    .done { text-align: center; display: grid; gap: 14px; justify-items: center; }
  `]
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly lang = signal<Lang>((localStorage.getItem('q-lang') as Lang) === 'en' ? 'en' : 'ar');
  readonly t = computed(() => R_COPY[this.lang()]);
  readonly plans = PLANS;
  readonly planNames = computed(() => COPY[this.lang()].plans.map((p) => p.name));
  readonly whatsUrl = DEMO_CONTACT_URL;
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
    whatsapp: ['', [Validators.required, Validators.pattern(/^\+?[0-9][0-9\s\-]{6,30}$/)]],
    plan: ['starter', Validators.required],
  });

  constructor() {
    const plan = this.route.snapshot.queryParamMap.get('plan');
    if (plan && PLANS.some((p) => p.key === plan)) {
      this.form.controls.plan.setValue(plan);
    }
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

  onSubmit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (this.form.controls.password.value !== this.form.controls.confirm.value) {
      this.form.controls.confirm.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);
    const v = this.form.getRawValue();
    this.http.post('/api/v1/auth/register', {
      name: v.name, email: v.email, password: v.password, password_confirmation: v.confirm,
      whatsapp: v.whatsapp, plan: v.plan,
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
