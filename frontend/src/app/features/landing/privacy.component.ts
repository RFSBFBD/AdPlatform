import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteTrackerService } from './site-tracker.service';

type Lang = 'en' | 'ar';

const TEXT = {
  en: {
    dir: 'ltr', switchTo: 'العربية', back: 'Back to the site', terms: 'Terms of use',
    title: 'Privacy policy',
    updated: 'Last updated: 5 December 2026.',
    intro: 'This policy covers the Qarrarat website and the Qarrarat account: what we collect, why, who we share it with, and how you can get it deleted.',
    whoTitle: 'Who is responsible',
    who: 'Qarrarat is an advertising analytics platform. The platform owner is the data controller and can be reached on WhatsApp at +20 105 537 0118.',
    collectTitle: 'What we collect',
    collect: [
      'Account details you enter: your name, work email, WhatsApp number with its country code, the plan you choose and any discount code you use.',
      'Account state: whether your email is confirmed, whether the platform owner approved the account, and your plan and subscription dates.',
      'Usage data: sign-in times, the pages and settings you open in the product, and the language you pick.',
      'Advertising data, only when you connect a platform account: the access tokens the platform issues, the ad accounts you pick, and the campaign and delivery figures needed for your reports.',
      'Support messages you send us on WhatsApp or email.'
    ],
    useTitle: 'What we use it for',
    use: [
      'Creating and running your account, confirming your email and waiting for the owner to approve the account.',
      'Building your reports and dashboards from the accounts you connect.',
      'Billing and plan limits, and answering your support requests.',
      'Keeping the product secure and preventing abuse.'
    ],
    shareTitle: 'Who we share it with',
    share: 'We do not sell your data and we do not share it for advertising. We use service providers that process it only to run the product: our hosting provider (Vercel), our database provider (Neon) and our email provider that sends confirmation and sign-in codes. When you connect an advertising platform, that platform receives the requests needed to read your reports, under its own terms. We also disclose data when the law requires it.',
    secTitle: 'How we protect it',
    sec: 'Passwords are stored as one-way hashes, never as readable text. Access to accounts and data is limited to the platform team, and every connection to the product uses HTTPS.',
    keepTitle: 'How long we keep it',
    keep: (d: number) => `Account and advertising data are kept while your account is open and for up to 30 days after you ask us to delete it, to settle billing and legal records. Website statistics are deleted automatically after ${d} days.`,
    rightsTitle: 'Your rights',
    rights: 'You can ask for a copy of your data, ask us to correct it, or ask us to delete your account and everything in it. Send the request from your registered email or from your registered WhatsApp number to +20 105 537 0118 and we will act on it. Deleting your account ends your access and removes the connected platform tokens.',
    statsTitle: 'Website statistics',
    offTitle: 'Statistics are switched off',
    offText: 'Right now this site does not count visits, clicks or scrolling, and no tracking ID is stored in your browser.',
    onTitle: 'What we count, only if you allow it',
    items: [
      'Page views, how far you scroll (25, 50, 75, 100 percent) and which buttons you click (sign in, request a demo, language).',
      'A random ID saved in your browser (local storage) so we can tell visits from the same browser apart. This ID is pseudonymous: it is not your name, but it can single out one browser.',
      'We do not store your name, email, IP address, browser details or anything you type in these statistics. Our hosting provider may keep its normal server logs, which we do not use for this.',
      'Nothing is sent before you press Allow. No advertising cookies. No sharing with other companies: the data stays in Qarrarat\'s own database.'
    ],
    choiceTitle: 'Your choice',
    now: { yes: 'Current choice: allowed.', no: 'Current choice: not allowed.', none: 'You have not chosen yet.' },
    allow: 'Allow', withdraw: 'Withdraw and delete my data',
    withdrew: 'Done. Tracking is off in this browser and the events stored under its ID were deleted.',
    brandTitle: 'Platform names',
    brand: 'Names and logos of Meta, Google, TikTok, Snapchat, X, Pinterest, LinkedIn, Microsoft and Amazon belong to their owners. Naming them on this site does not mean any partnership with Qarrarat or endorsement of it.',
    contact: 'Questions about this policy? Message us on WhatsApp at +20 105 537 0118.'
  },
  ar: {
    dir: 'rtl', switchTo: 'English', back: 'رجوع للموقع', terms: 'شروط الاستخدام',
    title: 'سياسة الخصوصية',
    updated: 'آخر تحديث: 5 ديسمبر 2026.',
    intro: 'السياسة دي بتغطي موقع قرارات وحسابك في قرارات: بنجمع إيه، وليه، ومين بنشاركه معاه، وإزاي تطلب مسح بياناتك.',
    whoTitle: 'مين المسؤول',
    who: 'قرارات منصة تحليلات إعلانية. صاحب المنصة هو المسؤول عن البيانات، وتقدر تتواصل معاه على واتساب 010555370118.',
    collectTitle: 'بنجمع إيه',
    collect: [
      'بيانات الحساب اللي بتكتبها: اسمك، بريد العمل، رقم الواتساب برقم الدولة، الباقة اللي اخترتها، وأي كود خصم استخدمته.',
      'حالة الحساب: إذا كان بريدك متأكد، وإذا كان مسؤول المنصة وافق على الحساب، وباقتك وتواريخ الاشتراك.',
      'بيانات الاستخدام: أوقات تسجيل الدخول، والصفحات والإعدادات اللي بتفتحها في المنصة، واللغة اللي تختارها.',
      'بيانات المنصات الإعلانية، بس لما تربط حساب: رموز الوصول اللي المنصة بتصدرها، والحسابات الإعلانية اللي تختارها، وأرقام الحملات والتسليم اللازمة لتقاريرك.',
      'رسائل الدعم اللي بتبعتها لنا على واتساب أو الإيميل.'
    ],
    useTitle: 'بنستخدمها في إيه',
    use: [
      'إنشاء حسابك وتشغيله، وتأكيد بريدك، وانتظار موافقة المسؤول على الحساب.',
      'بناء تقاريرك ولوحاتك من الحسابات اللي تربطها.',
      'الفواتير وحدود الباقة، والرد على طلبات الدعم.',
      'تأمين المنصة ومنع إساءة الاستخدام.'
    ],
    shareTitle: 'مين بنشارك معاه',
    share: 'مش بنبيع بياناتك ولا بنشاركها للإعلانات. بنستخدم مزوّدي خدمة بيعالجوها بس عشان المنصة تشتغل: الاستضافة (Vercel)، قاعدة البيانات (Neon)، ومزوّد البريد اللي بيبعت أكواد التأكيد والدخول. ولما تربط منصة إعلانية، المنصة دي بتستقبل الطلبات اللازمة لقراءة تقاريرك وفق شروطها. وبنكشف البيانات كمان لو القانون بيطلب كده.',
    secTitle: 'بنحميها إزاي',
    sec: 'كلمات السر متخزنة كـ hash في اتجاه واحد، مش نص مقروء. الوصول للحسابات والبيانات مقصور على فريق المنصة، وكل الاتصالات بالمنصة مشفّرة بـ HTTPS.',
    keepTitle: 'بنحتفظ بيها قد إيه',
    keep: (d: number) => `بيانات الحساب والمنصات الإعلانية بتفضل طول ما حسابك مفتوح، ولمدة أقصاها 30 يوم بعد ما تطلب مسحها، لتسوية الفواتير والسجلات القانونية. إحصائيات الموقع بتتمسح تلقائيًا بعد ${d} يوم.`,
    rightsTitle: 'حقوقك',
    rights: 'تقدر تطلب نسخة من بياناتك، أو تصحيحها، أو مسح حسابك وكل اللي فيه. ابعت الطلب من بريدك المسجل أو من رقم الواتساب المسجل على 010555370118 وهننفذه. مسح الحساب بينهي وصولك وبيمسح رموز المنصات المربوطة.',
    statsTitle: 'إحصائيات الموقع',
    offTitle: 'الإحصائيات مقفولة',
    offText: 'دلوقتي الموقع مش بيعدّ الزيارات ولا الضغطات ولا التمرير، ومفيش رقم تتبع متخزن في متصفحك.',
    onTitle: 'اللي بنعدّه، لو سمحت بس',
    items: [
      'مشاهدات الصفحة، وقد إيه نزلت في الصفحة (25 و50 و75 و100 في المية)، وأنهي أزرار ضغطت عليها (تسجيل الدخول، طلب عرض، اللغة).',
      'رقم عشوائي محفوظ في متصفحك (local storage) عشان نفرق بين زيارات نفس المتصفح. الرقم ده pseudonymous: مش اسمك، بس ممكن يميّز متصفح واحد.',
      'مش بنخزّن اسمك ولا إيميلك ولا عنوان IP ولا بيانات المتصفح ولا أي حاجة بتكتبها في الإحصائيات دي. مزوّد الاستضافة ممكن يحتفظ بسجلات السيرفر العادية، ومش بنستخدمها في ده.',
      'مفيش حاجة بتتبعت قبل ما تدوس موافق. مفيش كوكيز إعلانات. ومفيش مشاركة مع شركات تانية: البيانات بتفضل في قاعدة بيانات قرارات.'
    ],
    choiceTitle: 'اختيارك',
    now: { yes: 'اختيارك الحالي: موافق.', no: 'اختيارك الحالي: مش موافق.', none: 'لسه ما اخترتش.' },
    allow: 'موافق', withdraw: 'اسحب موافقتي وامسح بياناتي',
    withdrew: 'تمام. التتبع اتقفل في المتصفح ده واتمسحت الأحداث المخزنة برقمه.',
    brandTitle: 'أسماء المنصات',
    brand: 'أسماء وشعارات Meta وGoogle وTikTok وSnapchat وX وPinterest وLinkedIn وMicrosoft وAmazon ملك لأصحابها. ذكرها في الموقع لا يعني شراكة مع قرارات أو اعتمادًا منها.',
    contact: 'لو عندك سؤال عن السياسة دي، كلّمنا على واتساب 010555370118.'
  }
};

/** Public privacy notice: account data, advertising data, and the site statistics with a way to change or withdraw consent. */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="wrap" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="top">
        <a routerLink="/">{{ t().back }}</a>
        <span class="links">
          <a routerLink="/terms">{{ t().terms }}</a>
          <button type="button" class="link" (click)="toggle()">{{ t().switchTo }}</button>
        </span>
      </div>
      <h1>{{ t().title }}</h1>
      <p class="small">{{ t().updated }}</p>
      <p>{{ t().intro }}</p>

      <h2>{{ t().whoTitle }}</h2>
      <p>{{ t().who }}</p>

      <h2>{{ t().collectTitle }}</h2>
      <ul>@for (i of t().collect; track i) { <li>{{ i }}</li> }</ul>

      <h2>{{ t().useTitle }}</h2>
      <ul>@for (i of t().use; track i) { <li>{{ i }}</li> }</ul>

      <h2>{{ t().shareTitle }}</h2>
      <p>{{ t().share }}</p>

      <h2>{{ t().secTitle }}</h2>
      <p>{{ t().sec }}</p>

      <h2>{{ t().keepTitle }}</h2>
      <p>{{ t().keep(retention()) }}</p>

      <h2>{{ t().rightsTitle }}</h2>
      <p>{{ t().rights }}</p>

      <h2>{{ t().statsTitle }}</h2>
      @if (!enabled()) {
        <h3>{{ t().offTitle }}</h3>
        <p>{{ t().offText }}</p>
      } @else {
        <h3>{{ t().onTitle }}</h3>
        <ul>@for (i of t().items; track i) { <li>{{ i }}</li> }</ul>
        <h3>{{ t().choiceTitle }}</h3>
        <p class="state">{{ t().now[choice()] }}</p>
        <div class="row">
          <button type="button" class="btn primary" (click)="allow()" [disabled]="choice() === 'yes'">{{ t().allow }}</button>
          <button type="button" class="btn" (click)="withdraw()">{{ t().withdraw }}</button>
        </div>
        @if (withdrew()) { <p class="ok">{{ t().withdrew }}</p> }
      }

      <h2>{{ t().brandTitle }}</h2>
      <p>{{ t().brand }}</p>

      <p class="small">{{ t().contact }}</p>
    </div>
  `,
  styles: [`
    .wrap { max-width: 720px; margin: 0 auto; padding: 24px; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; line-height: 1.7; color: #101828; }
    .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
    .links { display: inline-flex; gap: 14px; align-items: center; }
    a, .link { color: #1d4ed8; background: none; border: 0; cursor: pointer; font: inherit; }
    h1 { font-size: 28px; margin: 0 0 6px; }
    h2 { margin-top: 28px; font-size: 20px; }
    h3 { margin-top: 20px; font-size: 17px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn { padding: 10px 16px; border-radius: 10px; border: 1px solid #1d4ed8; background: #fff; color: #1d4ed8; font-weight: 600; cursor: pointer; }
    .btn.primary { background: #1d4ed8; color: #fff; }
    .btn:disabled { opacity: .5; cursor: default; }
    .ok { color: #067647; } .small { color: #667085; font-size: 14px; margin-top: 20px; }
  `]
})
export class PrivacyComponent implements OnInit {
  private readonly tracker = inject(SiteTrackerService);
  readonly lang = signal<Lang>('en');
  readonly t = computed(() => TEXT[this.lang()]);
  readonly enabled = signal(false);
  readonly retention = signal(365);
  readonly choice = signal<'yes' | 'no' | 'none'>('none');
  readonly withdrew = signal(false);

  ngOnInit(): void {
    this.choice.set(this.tracker.consent() ?? 'none');
    this.tracker.isEnabled().then((on) => this.enabled.set(on));
    fetch('/api/v1/site-config').then((r) => r.json()).then((j) => {
      const d = Number(j?.data?.retention_days);
      if (d > 0) this.retention.set(d);
    }).catch(() => undefined);
  }

  toggle(): void { this.lang.update((l) => (l === 'en' ? 'ar' : 'en')); }

  allow(): void {
    this.tracker.allow();
    this.choice.set('yes');
    this.withdrew.set(false);
  }

  withdraw(): void {
    this.tracker.withdraw();
    this.choice.set('no');
    this.withdrew.set(true);
  }
}
