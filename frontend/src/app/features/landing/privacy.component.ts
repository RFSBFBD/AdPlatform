import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteTrackerService } from './site-tracker.service';

type Lang = 'en' | 'ar';

const TEXT = {
  en: {
    dir: 'ltr', switchTo: 'العربية', back: 'Back to the site', title: 'Privacy notice',
    intro: 'This notice covers the Qarrarat public page (/welcome). Signing in to the product is covered by your agreement with Qarrarat.',
    brandTitle: 'Platform names',
    brand: 'Names and logos of Meta, Google, TikTok, Snapchat, X, Pinterest, LinkedIn, Microsoft and Amazon belong to their owners. Naming them on this site does not mean any partnership with Qarrarat or endorsement of it.',
    offTitle: 'Statistics are switched off',
    offText: 'Right now this site does not count visits, clicks or scrolling, and no tracking ID is stored in your browser.',
    onTitle: 'What we count, only if you allow it',
    items: [
      'Page views, how far you scroll (25, 50, 75, 100 percent) and which buttons you click (sign in, request a demo, language).',
      'A random ID saved in your browser (local storage) so we can tell visits from the same browser apart. This ID is pseudonymous: it is not your name, but it can single out one browser.',
      'We do not store your name, email, IP address, browser details or anything you type in these statistics. Our hosting provider may keep its normal server logs, which we do not use for this.',
      'Nothing is sent before you press Allow. No advertising cookies. No sharing with other companies: the data stays in Qarrarat\'s own database.'
    ],
    keepTitle: 'How long we keep it',
    keep: (d: number) => `Events are deleted automatically after ${d} days.`,
    choiceTitle: 'Your choice',
    now: { yes: 'Current choice: allowed.', no: 'Current choice: not allowed.', none: 'You have not chosen yet.' },
    allow: 'Allow', withdraw: 'Withdraw and delete my data',
    withdrew: 'Done. Tracking is off in this browser and the events stored under its ID were deleted.',
    contact: 'To ask about or delete your data, contact the site owner through the details on the page where you found this link.'
  },
  ar: {
    dir: 'rtl', switchTo: 'English', back: 'رجوع للموقع', title: 'إشعار الخصوصية',
    intro: 'الإشعار ده بيخص الصفحة العامة لـ قرارات (/welcome). استخدام المنتج بعد تسجيل الدخول له اتفاقه الخاص مع قرارات.',
    brandTitle: 'أسماء المنصات',
    brand: 'أسماء وشعارات Meta وGoogle وTikTok وSnapchat وX وPinterest وLinkedIn وMicrosoft وAmazon ملك لأصحابها. ذكرها في الموقع لا يعني شراكة مع قرارات أو اعتمادًا منها.',
    offTitle: 'الإحصائيات مقفولة',
    offText: 'دلوقتي الموقع مش بيعدّ الزيارات ولا الضغطات ولا التمرير، ومفيش رقم تتبع متخزن في متصفحك.',
    onTitle: 'اللي بنعدّه، لو سمحت بس',
    items: [
      'مشاهدات الصفحة، وقد إيه نزلت في الصفحة (25 و50 و75 و100 في المية)، وأنهي أزرار ضغطت عليها (تسجيل الدخول، طلب عرض، اللغة).',
      'رقم عشوائي محفوظ في متصفحك (local storage) عشان نفرق بين زيارات نفس المتصفح. الرقم ده pseudonymous: مش اسمك، بس ممكن يميّز متصفح واحد.',
      'مش بنخزّن اسمك ولا إيميلك ولا عنوان IP ولا بيانات المتصفح ولا أي حاجة بتكتبها في الإحصائيات دي. مزوّد الاستضافة ممكن يحتفظ بسجلات السيرفر العادية، ومش بنستخدمها في ده.',
      'مفيش حاجة بتتبعت قبل ما تدوس موافق. مفيش كوكيز إعلانات. ومفيش مشاركة مع شركات تانية: البيانات بتفضل في قاعدة بيانات قرارات.'
    ],
    keepTitle: 'بنحتفظ بيها قد إيه',
    keep: (d: number) => `الأحداث بتتمسح تلقائيًا بعد ${d} يوم.`,
    choiceTitle: 'اختيارك',
    now: { yes: 'اختيارك الحالي: موافق.', no: 'اختيارك الحالي: مش موافق.', none: 'لسه ما اخترتش.' },
    allow: 'موافق', withdraw: 'اسحب موافقتي وامسح بياناتي',
    withdrew: 'تمام. التتبع اتقفل في المتصفح ده واتمسحت الأحداث المخزنة برقمه.',
    contact: 'لو عايز تسأل عن بياناتك أو تمسحها، كلّم صاحب الموقع من بيانات التواصل في الصفحة اللي جيت منها.'
  }
};

/** Public privacy notice with a way to change or withdraw consent at any time. */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="wrap" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="top">
        <a routerLink="/welcome">{{ t().back }}</a>
        <button type="button" class="link" (click)="toggle()">{{ t().switchTo }}</button>
      </div>
      <h1>{{ t().title }}</h1>
      <p>{{ t().intro }}</p>
      <h2>{{ t().brandTitle }}</h2>
      <p>{{ t().brand }}</p>

      @if (!enabled()) {
        <h2>{{ t().offTitle }}</h2>
        <p>{{ t().offText }}</p>
      } @else {
        <h2>{{ t().onTitle }}</h2>
        <ul>@for (i of t().items; track i) { <li>{{ i }}</li> }</ul>
        <h2>{{ t().keepTitle }}</h2>
        <p>{{ t().keep(retention()) }}</p>
        <h2>{{ t().choiceTitle }}</h2>
        <p class="state">{{ t().now[choice()] }}</p>
        <div class="row">
          <button type="button" class="btn primary" (click)="allow()" [disabled]="choice() === 'yes'">{{ t().allow }}</button>
          <button type="button" class="btn" (click)="withdraw()">{{ t().withdraw }}</button>
        </div>
        @if (withdrew()) { <p class="ok">{{ t().withdrew }}</p> }
      }
      <p class="small">{{ t().contact }}</p>
    </div>
  `,
  styles: [`
    .wrap { max-width: 720px; margin: 0 auto; padding: 24px; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; line-height: 1.6; color: #101828; }
    .top { display: flex; justify-content: space-between; margin-bottom: 16px; }
    a, .link { color: #1d4ed8; background: none; border: 0; cursor: pointer; font: inherit; }
    h2 { margin-top: 28px; font-size: 20px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn { padding: 10px 16px; border-radius: 10px; border: 1px solid #1d4ed8; background: #fff; color: #1d4ed8; font-weight: 600; cursor: pointer; }
    .btn.primary { background: #1d4ed8; color: #fff; }
    .btn:disabled { opacity: .5; cursor: default; }
    .ok { color: #067647; } .small { color: #667085; font-size: 14px; margin-top: 28px; }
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
