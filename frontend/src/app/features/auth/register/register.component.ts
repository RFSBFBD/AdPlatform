import { Component, computed, effect, inject, signal } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PlansService } from '../../../core/services/plans.service';
import { HttpClient } from '@angular/common/http';
import { CURRENCY, DEMO_CONTACT_URL, Lang } from '../../landing/landing.content';
import { formatLocalDate } from '../../../core/i18n/local-date';
import { ARAB_COUNTRIES, countryByCode, nationalDigits, toE164 } from '../../../shared/phone/countries';
import { LandingHeaderComponent } from '../../../shared/landing-header/landing-header.component';
import { PlanCardsComponent, PlanChoice } from '../../../shared/plan-cards/plan-cards.component';

type RegisterCopy = {
  dir: 'ltr' | 'rtl'; title: string; sub: string; name: string; email: string; password: string;
  confirm: string; whatsapp: string; whatsappHint: string; emailCodeHint: string; goLogin: string; planLabel: string; perMonth: string; custom: string; errTooMany: string;
  submit: string; haveAccount: string; signIn: string; back: string; switchTo: string;
  successTitle: string; successBody: string; successWhats: string; errRequired: string; errEmail: string;
  errPassword: string; errConfirm: string; errWhats: string; errGeneric: string; errEmailTaken: string; workspaces: string;
  sendCode: string; sending: string; verifyCode: string; checking: string; codePlaceholder: string;
  verifiedBadge: string; testMode: string; resend: string; resendIn: string; verifyFirst: string; codeWrong: string;
  discountLabel: string; discountPlaceholder: string; discountApplied: string; finalPrice: string; allPlans: string;
  websiteLabel: string; websiteHint: string; trialNote: string; trialStartedTitle: string; trialStartedBody: string;
  trialRejectedTitle: string; trialRejectedBody: string; trialEnds: string; choosePlan: string; startTrial: string; trialBadge: string;
};

const R_COPY: Record<Lang, RegisterCopy> = {
  ar: {
    dir: 'rtl', title: 'أنشئ حساب وكالتك', sub: 'سجّل واختر خطتك. تأكيد الحساب بيتم على بريدك الإلكتروني.',
    name: 'اسم الوكالة', email: 'البريد الإلكتروني للعمل', password: 'كلمة المرور', confirm: 'تأكيد كلمة المرور',
    whatsapp: 'رقم الواتساب', whatsappHint: 'نتواصل معك عليه لتفعيل الحساب. اكتبه بالصيغة الدولية مع رمز الدولة.',
    emailCodeHint: 'لينك تأكيد الحساب هيتبعت على بريدك الإلكتروني بعد التسجيل.',
    goLogin: 'افتح صفحة تأكيد الإيميل',
    planLabel: 'اختر خطتك', perMonth: 'ج.م في الشهر', custom: 'سعر مخصص', submit: 'إرسال الطلب',
    haveAccount: 'عندك حساب بالفعل؟', signIn: 'تسجيل الدخول', back: 'العودة للصفحة الرئيسية', switchTo: 'English',
    successTitle: 'تم استلام طلبك', successBody: 'حسابك الآن قيد الانتظار. سنتواصل معك على واتساب لإتمام الاشتراك وتفعيل الحساب.',
    successWhats: 'تواصل معنا على واتساب', errRequired: 'هذا الحقل مطلوب.', errEmail: 'اكتب بريدًا إلكترونيًا صحيحًا.',
    errPassword: 'كلمة المرور 12 حرفًا على الأقل، بحرف كبير وحرف صغير ورقم ورمز.', errConfirm: 'كلمتا المرور غير متطابقتين.', errWhats: 'اكتب رقم واتساب صحيحًا.',
    errGeneric: 'تعذّر إرسال الطلب. حاول مرة أخرى.', errTooMany: 'محاولات تسجيل كتير من نفس الشبكة. جرّب تاني بعد {n} دقيقة.', errEmailTaken: 'هذا البريد مسجل بالفعل. جرّب تسجيل الدخول.', workspaces: 'مساحات عملاء',
    sendCode: 'أرسل كود التحقق', sending: 'جارٍ الإرسال…', verifyCode: 'تأكيد الكود', checking: 'جارٍ التحقق…',
    codePlaceholder: 'الكود المكوّن من 6 أرقام', verifiedBadge: 'رقم الواتساب مؤكد ✓', testMode: 'وضع اختبار — الكود',
    resend: 'أرسل كود جديد', resendIn: 'أعد الإرسال بعد', verifyFirst: 'أكد رقم الواتساب بكود التحقق قبل إرسال الطلب.',
    codeWrong: 'الكود غير صحيح. راجع الرسالة وحاول مرة أخرى.',
    discountLabel: 'كود خصم (اختياري)', discountPlaceholder: 'اكتب الكود', discountApplied: 'الخصم مطبّق',
    finalPrice: 'السعر بعد الخصم', allPlans: 'شوف كل الخطط والمقارنة',
    websiteLabel: 'موقع الشركة (اختياري)', websiteHint: 'اكتب الدومين، مثال: agency.com — بيمنع تكرار التجربة المجانية لنفس الشركة.',
    trialNote: 'التجربة المجانية 3 أيام وتبدأ فورًا من غير موافقة. بعدها تختار خطة مدفوعة.',
    trialStartedTitle: 'خطوة واحدة والتجربة تبدأ', trialStartedBody: 'افتح لينك التحقق اللي بعتناه على بريدك، والتجربة 3 أيام تبدأ من لحظة التأكيد.',
    trialRejectedTitle: 'التجربة المجانية غير متاحة لهذا الحساب', trialRejectedBody: 'الشركة دي استخدمت تجربة قبل كده. سجّلنا طلبك، واختر خطة مدفوعة أو كلّمنا على واتساب.',
    trialEnds: 'تنتهي التجربة', choosePlan: 'اختر خطة مدفوعة', startTrial: 'التجربة المجانية — 3 أيام', trialBadge: '3 أيام مجانًا',
  },
  en: {
    dir: 'ltr', title: 'Create your agency account', sub: 'Sign up and pick your plan. Your account is confirmed by email.',
    name: 'Agency name', email: 'Work email', password: 'Password', confirm: 'Confirm password',
    whatsapp: 'WhatsApp number', whatsappHint: 'We contact you on it to activate the account. Include the country code.',
    emailCodeHint: 'The verification link is sent to your email address after signing up.',
    goLogin: 'Go to the email confirmation page',
    planLabel: 'Choose your plan', perMonth: 'EGP per month', custom: 'Custom price', submit: 'Send request',
    haveAccount: 'Already have an account?', signIn: 'Sign in', back: 'Back to the landing page', switchTo: 'العربية',
    successTitle: 'Request received', successBody: 'Your account is now pending. We will contact you on WhatsApp to complete the subscription and activate it.',
    successWhats: 'Chat with us on WhatsApp', errRequired: 'This field is required.', errEmail: 'Enter a valid email address.',
    errPassword: 'At least 12 characters, with upper and lower case, a number and a symbol.', errConfirm: 'Passwords do not match.', errWhats: 'Enter a valid WhatsApp number.',
    errGeneric: 'Could not send the request. Try again.', errTooMany: 'Too many sign-up attempts from this network. Try again in {n} minutes.', errEmailTaken: 'This email is already registered. Try signing in.', workspaces: 'client workspaces',
    sendCode: 'Send verification code', sending: 'Sending…', verifyCode: 'Confirm code', checking: 'Checking…',
    codePlaceholder: 'The 6-digit code', verifiedBadge: 'WhatsApp number confirmed ✓', testMode: 'Test mode — code',
    resend: 'Send a new code', resendIn: 'Resend in', verifyFirst: 'Confirm the WhatsApp number with the code before sending the request.',
    codeWrong: 'That code is not correct. Check the message and try again.',
    discountLabel: 'Discount code (optional)', discountPlaceholder: 'Enter the code', discountApplied: 'Discount applied',
    finalPrice: 'Price after discount', allPlans: 'See every plan and the comparison',
    websiteLabel: 'Company website (optional)', websiteHint: 'Enter the domain, e.g. agency.com. It stops a second free trial for the same company.',
    trialNote: 'The free trial is 3 days and starts right away, no approval needed. After it ends you pick a paid plan.',
    trialStartedTitle: 'One step and your trial starts', trialStartedBody: 'Open the verification link we sent to your email; the 3-day trial starts the moment you confirm.',
    trialRejectedTitle: 'The free trial is not available for this account', trialRejectedBody: 'This company already used a trial. Your request is saved: pick a paid plan or talk to us on WhatsApp.',
    trialEnds: 'Trial ends', choosePlan: 'Choose a paid plan', startTrial: 'Free trial — 3 days', trialBadge: '3 days free',
  },
};

/** Public self-signup: creates a pending agency account. The owner activates it after payment on WhatsApp. */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LandingHeaderComponent, PlanCardsComponent],
  template: `
    <div class="page" [attr.lang]="lang()" [attr.dir]="t().dir">
      <app-landing-header [lang]="lang()" (toggleLang)="toggleLang()"></app-landing-header>

      <main class="wrap">
        <aside class="brand-panel" aria-hidden="true">
          <div class="bp-brand">
            <svg viewBox="0 0 120 120" width="44" height="44" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
            <span class="bp-name">Qarrarat</span>
          </div>
          <div class="bp-mid">
            <p class="bp-kicker">Cross-channel intelligence</p>
            <h2 class="bp-title">{{ t().title }}</h2>
            <ul class="bp-plats"><li>Meta</li><li>Google Ads</li><li>TikTok</li><li>Snapchat</li><li>X Ads</li></ul>
          </div>
          <div class="bp-bars" aria-hidden="true"><span style="height:38%"></span><span style="height:62%"></span><span style="height:48%"></span><span style="height:82%"></span><span style="height:66%"></span><span style="height:94%"></span></div>
        </aside>
        @if (done()) {
          <section class="card done">
            @if (result().trialStarted) {
              <h1>{{ t().trialStartedTitle }}</h1>
              <p>{{ t().trialStartedBody }}</p>
              @if (result().trialEndsAt) { <p class="sub">{{ t().trialEnds }}: {{ formatLocalDate(result().trialEndsAt, lang()) }}</p> }
              <a routerLink="/login" class="btn primary">{{ t().goLogin }}</a>
              <a routerLink="/plans" class="btn">{{ t().allPlans }}</a>
            } @else if (result().trialRejected) {
              <h1>{{ t().trialRejectedTitle }}</h1>
              <p>{{ t().trialRejectedBody }}</p>
              @if (result().reasons.length) { <p class="sub">{{ result().reasons.join(' · ') }}</p> }
              <a routerLink="/plans" class="btn primary">{{ t().choosePlan }}</a>
              <a class="btn" [href]="whatsUrl" target="_blank" rel="noopener">{{ t().successWhats }}</a>
              <a routerLink="/login" class="btn">{{ t().goLogin }}</a>
            } @else {
              <h1>{{ t().successTitle }}</h1>
              <p>{{ t().successBody }}</p>
              <p class="sub">{{ t().emailCodeHint }}</p>
              <a routerLink="/verify-email" class="btn primary">{{ t().goLogin }}</a>
              <a class="btn" [href]="whatsUrl" target="_blank" rel="noopener">{{ t().successWhats }}</a>
              <a routerLink="/" class="btn">{{ t().back }}</a>
            }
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
              <div class="f">
                <span>{{ t().whatsapp }}</span>
                <div class="phone" dir="ltr">
                  <select [value]="country()" (change)="setCountry($any($event.target).value)" aria-label="country">
                    @for (c of countries; track c.code) {
                      <option [value]="c.code">{{ lang() === 'ar' ? c.ar : c.en }} ({{ c.dial }})</option>
                    }
                  </select>
                  <span class="dial" dir="ltr">{{ dial() }}</span>
                  <input type="tel" formControlName="whatsapp" autocomplete="tel-national" inputmode="numeric"
                         [placeholder]="placeholder()" />
                </div>
                <small>{{ t().whatsappHint }}</small>
                <small>{{ t().emailCodeHint }}</small>
                @if (invalid('whatsapp')) { <em>{{ t().errWhats }}</em> }
              </div>
              <label class="f"><span>{{ t().websiteLabel }}</span>
                <input type="text" formControlName="website" dir="ltr" placeholder="agency.com" autocomplete="url" />
                <small>{{ t().websiteHint }}</small>
              </label>

              @if (plansReady()) {
                <app-plan-cards [rows]="planChoices()" [selected]="form.controls.plan.value"
                                [legend]="t().planLabel" (pick)="form.controls.plan.setValue($event)"></app-plan-cards>
              } @else {
                <p class="planhint" role="status">
                  @if (plansService.failed()) {
                    {{ lang() === 'ar' ? 'ما قدرناش نجيب الخطط دلوقتي. جرّب تحديث الصفحة، أو كلّمنا على واتساب ونبعتلك الأسعار.' : 'We could not load the plans right now. Refresh the page, or contact us on WhatsApp and we will send you the prices.' }}
                    <a [href]="whatsUrl" target="_blank" rel="noopener">{{ lang() === 'ar' ? 'كلّمنا على واتساب' : 'Contact us on WhatsApp' }}</a>
                  } @else {
                    {{ lang() === 'ar' ? 'بنجهّز الخطط والأسعار…' : 'Loading the plans and prices…' }}
                  }
                </p>
              }
              @if (form.controls.plan.value === 'trial') {
                <p class="trialnote">{{ t().trialNote }}</p>
              }
              <a class="allplans" routerLink="/plans">{{ t().allPlans }}</a>

              <label class="f"><span>{{ t().discountLabel }}</span>
                <input type="text" formControlName="discount" dir="ltr" [placeholder]="t().discountPlaceholder" (blur)="checkDiscount()" />
                @if (discountPercent()) { <small class="discok">✓ {{ t().discountApplied }} (-{{ discountPercent() }}%)</small> }
                @if (discountMsg()) { <em>{{ discountMsg() }}</em> }
              </label>
              @if (finalPrice() !== null) {
                <p class="final">{{ t().finalPrice }}: <b>{{ finalPrice() | number }} {{ cur }}</b></p>
              }

              <button type="submit" class="btn primary wide" [disabled]="busy()">{{ t().submit }}</button>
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
    .phone { display: flex; align-items: stretch; gap: 8px; }
    .phone select { flex: 0 0 42%; padding: 10px; border-radius: 10px; border: 1px solid rgba(233,180,76,.35); background: #2a0817; color: #f6e9dc; font: inherit; }
    .phone .dial { display: inline-flex; align-items: center; padding: 0 10px; border-radius: 10px; background: rgba(233,180,76,.14); color: #e9b44c; font-weight: 700; }
    .phone input { flex: 1 1 auto; min-width: 0; }
    $bg: #4a0e27; $deep: #2a0817; $cream: #f6e9dc; $gold: #e9b44c; $coral: #ff7a6b; $mut: #d9c0b3;
    .page { background: $bg; color: $cream; min-height: 100vh; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; line-height: 1.7; }
    .page[lang='en'] { font-family: Syne, 'Segoe UI', system-ui, sans-serif; }
    a { color: inherit; }
    .bar { display: flex; justify-content: space-between; align-items: center; padding: 14px 5vw; border-bottom: 1px solid rgba(246,233,220,.14); }
    .home { font-family: Kufam, Almarai, system-ui, sans-serif; font-weight: 800; font-size: 20px; text-decoration: none; color: $gold; }
    .langsw { background: none; border: 0; color: $mut; cursor: pointer; font: inherit; &:hover { color: $cream; } }
    .wrap { display: flex; justify-content: center; padding: 40px 16px 80px; }
    .brand-panel { display: none; }
    @media (min-width: 1000px) {
      .wrap { display: grid; grid-template-columns: .85fr 1.15fr; gap: 44px; align-items: start; padding: 44px 5vw 80px; }
      .brand-panel { display: flex; flex-direction: column; gap: 30px; position: sticky; top: 92px; padding: 34px 30px; border-radius: 26px; background: linear-gradient(160deg, #4a0e27 0%, #2a0817 100%); border: 1px solid rgba(233,180,76,.28); }
      .bp-brand { display: flex; align-items: center; gap: 12px; }
      .bp-name { font-family: Kufam, Almarai, system-ui, sans-serif; font-weight: 800; font-size: 24px; color: $cream; }
      .bp-kicker { margin: 0 0 10px; font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: $gold; font-weight: 700; }
      .bp-title { margin: 0; font-family: Kufam, Almarai, system-ui, sans-serif; font-size: clamp(22px, 2.1vw, 30px); line-height: 1.5; color: $cream; }
      .bp-plats { list-style: none; display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 24px 0 0; }
      .bp-plats li { padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(246,233,220,.28); color: $mut; font-size: 13px; font-weight: 700; }
      .bp-bars { display: flex; align-items: flex-end; gap: 8px; height: 88px; }
      .bp-bars span { flex: 1; border-radius: 6px 6px 0 0; background: linear-gradient(180deg, #e9b44c, rgba(233,180,76,.18)); }
      .card { max-width: 640px; }
    }

    .card { width: 100%; max-width: 560px; background: $deep; border: 1px solid rgba(246,233,220,.18); border-radius: 22px; padding: 32px 28px; }
    h1 { font-family: Kufam, Almarai, system-ui, sans-serif; font-size: 26px; margin: 0 0 8px; }
    .page[lang='en'] h1 { font-family: Syne, system-ui, sans-serif; }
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
      b { font-family: Kufam, Almarai, system-ui, sans-serif; font-size: 17px; } .price { color: $gold; font-weight: 700; font-size: 14px; } .ws { grid-column: 1 / -1; color: $mut; font-size: 13px; }
      &.on { border-color: $gold; background: rgba(233,180,76,.12); } }
    .btn { display: inline-flex; justify-content: center; align-items: center; gap: 8px; padding: 12px 24px; border-radius: 99px; border: 2px solid rgba(246,233,220,.4); background: transparent; color: $cream; font-weight: 800; cursor: pointer; font-size: 15px; text-decoration: none; font-family: Kufam, Almarai, system-ui, sans-serif;
      &.primary { background: $gold; color: $bg; border-color: $gold; } &.wide { width: 100%; } &[disabled] { opacity: .5; cursor: default; } }
    .alt { margin: 18px 0 0; text-align: center; color: $mut; font-size: 14px; a { color: $gold; } }
    .google { margin-top: 14px; background: #fff; color: #1f2937; border-color: #fff; border-radius: 99px; font-weight: 700; }
    .google:hover { background: #f3f4f6; }
    .done { text-align: center; display: grid; gap: 14px; justify-items: center; }
    .ok { color: #7bd88f; font-weight: 700; font-size: 14px; margin: 0; }
    .otp { display: grid; gap: 8px; em { color: $coral; font-style: normal; font-size: 13px; } }
    .otprow { display: flex; gap: 8px; input { flex: 1; } }
    .otp input { background: rgba(242,243,250,.06); border: 1px solid rgba(246,233,220,.3); border-radius: 10px; padding: 10px 12px; color: $cream; font: inherit; letter-spacing: 3px; }
    .linkbtn { background: none; border: 0; color: $mut; text-decoration: underline; cursor: pointer; font: inherit; font-size: 13px; padding: 0; text-align: start; &[disabled] { opacity: .6; cursor: default; } }
    .dev { color: $gold; font-size: 13px; }
    .discok { color: #7bd88f; font-weight: 700; }
    .final { margin: 0; font-size: 14px; color: $mut; b { color: $gold; font-size: 18px; } }
    .allplans { color: $gold; font-size: 13px; text-decoration: underline; }
    .trialnote { margin: 0; font-size: 13px; color: $gold; background: rgba(233,180,76,.12); border: 1px solid rgba(233,180,76,.4); border-radius: 10px; padding: 8px 12px; }
  `]
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  readonly plansService = inject(PlansService);

  readonly lang = signal<Lang>((localStorage.getItem('q-lang') as Lang) === 'en' ? 'en' : 'ar');
  readonly t = computed(() => R_COPY[this.lang()]);
  /** Trial end date in the page language, not the app's default en-US. */
  readonly formatLocalDate = formatLocalDate;
  readonly countries = ARAB_COUNTRIES;
  /** The country the number belongs to; the dial code is never guessed from the digits. */
  readonly country = signal('EG');
  readonly dial = computed(() => countryByCode(this.country()).dial);
  readonly placeholder = computed(() => {
    const c = countryByCode(this.country());
    return '1'.repeat(c.min);
  });

  setCountry(code: string): void {
    this.country.set(code);
    this.form.controls.whatsapp.updateValueAndValidity();
  }

  /** The national number has to match the length the chosen country actually uses. */
  private readonly phoneLength = (control: { value: unknown }): Record<string, boolean> | null => {
    const digits = nationalDigits(String(control.value ?? ''));
    const c = countryByCode(this.country());
    if (!digits) return { required: true };
    return digits.length >= c.min && digits.length <= c.max ? null : { phoneLength: true };
  };
  /** Show the plan list only once the catalogue has real rows, or when it truly failed. */
  readonly planChoices = computed<PlanChoice[]>(() => this.plans().map((p) => ({
    key: p.key,
    name: p.name,
    priceText: p.monthly === null ? this.t().custom : `${p.monthly.toLocaleString('en-US')} ${this.t().perMonth}`,
    noteText: p.workspaces === null ? undefined : this.wsLabel(p.workspaces),
    badgeText: p.key === 'trial' ? this.t().trialBadge : undefined,
  })));

  readonly plansReady = computed(() => (this.plansService.catalog()?.length ?? 0) > 0);

  /** The owner's catalogue is the only source of prices on this form. */
  readonly plans = computed(() => {
    const lang = this.lang();
    return (this.plansService.catalog() ?? []).map((r) => ({
      key: r.key,
      name: (lang === 'ar' ? r.label_ar : r.label_en) || r.key,
      monthly: r.price_egp,
      workspaces: r.workspaces,
    }));
  });
  readonly whatsUrl = DEMO_CONTACT_URL;
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly result = signal<{ trialStarted: boolean; trialRejected: boolean; trialEndsAt: string | null; reasons: string[] }>(
    { trialStarted: false, trialRejected: false, trialEndsAt: null, reasons: [] },
  );
  readonly errorMessage = signal<string | null>(null);
  readonly discountPercent = signal<number | null>(null);
  readonly discountMsg = signal<string | null>(null);
  readonly cur = CURRENCY[this.lang()];

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(12), RegisterComponent.strongPassword]],
    confirm: ['', Validators.required],
    whatsapp: ['', [(control: AbstractControl) => this.phoneLength(control)]],
    discount: [''],
    website: [''],
    plan: ['starter', Validators.required],
  });

  constructor() {
    this.plansService.load();
    const plan = this.route.snapshot.queryParamMap.get('plan');
    if (plan) {
      this.form.controls.plan.setValue(plan);
    }
    // The catalogue decides which keys exist; a selection it does not carry is replaced
    // by the first plan he does offer instead of being submitted as an unknown plan.
    effect(() => {
      const keys = (this.plansService.catalog() ?? []).map((r) => r.key);
      if (!keys.length) return;
      if (!keys.includes(this.form.controls.plan.value)) {
        this.form.controls.plan.setValue(keys[0]);
      }
    });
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

  /** "1 client workspace", not "1 مساحات عملاء": the count and the noun agree. */
  wsLabel(n: number | null): string {
    if (n === null) return '';
    if (this.lang() === 'ar') return n === 1 ? 'مساحة عميل واحدة' : `${n} مساحات عملاء`;
    return n === 1 ? '1 client workspace' : `${n} client workspaces`;
  }

  /** Twelve characters with upper and lower case, a digit and a symbol. */
  private static strongPassword(control: AbstractControl): ValidationErrors | null {
    const value = String(control.value ?? '');
    if (value.length < 12) return { passwordLength: true };
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/[0-9]/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
      return { passwordMix: true };
    }
    return null;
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
      whatsapp: toE164(this.dial(), v.whatsapp), plan: v.plan,
      website: v.website || undefined,
      discount_code: v.discount || undefined,
    }).subscribe({
      next: (res: any) => {
        this.busy.set(false);
        this.result.set({
          trialStarted: !!res?.trial_started,
          trialRejected: !!res?.trial_rejected,
          trialEndsAt: res?.trial_ends_at ?? null,
          reasons: Array.isArray(res?.trial_reasons) ? res.trial_reasons : [],
        });
        this.done.set(true);
      },
      error: (err) => {
        this.busy.set(false);
        const emailTaken = err?.status === 422 && !!err?.error?.errors?.email;
        const code = String(err?.error?.error?.code ?? '');
        const serverMessage = String(err?.error?.error?.message ?? '');

        // A refused sign-up says why. "Try again" over a rate limit sends the person
        // back into the same wall without telling them how long it lasts.
        if (!emailTaken && (err?.status === 429 || code === 'RATE_LIMIT_EXCEEDED')) {
          const seconds = Number((serverMessage.match(/(\d+)\s*second/i) || [])[1] || 0);
          const minutes = seconds > 0 ? Math.max(1, Math.ceil(seconds / 60)) : null;
          this.errorMessage.set(this.t().errTooMany.replace('{n}', String(minutes ?? 15)));
          return;
        }

        this.errorMessage.set(emailTaken ? this.t().errEmailTaken : this.t().errGeneric);
      },
    });
  }
}
