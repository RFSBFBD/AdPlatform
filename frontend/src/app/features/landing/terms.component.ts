import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

type Lang = 'en' | 'ar';

const TEXT = {
  en: {
    dir: 'ltr', switchTo: 'العربية', back: 'Back to the site', privacy: 'Privacy policy',
    title: 'Terms of use',
    updated: 'Last updated: 5 December 2026.',
    intro: 'These terms govern your use of Qarrarat, an advertising analytics platform. By creating an account or using the product you agree to them.',
    serviceTitle: 'The service',
    service: 'Qarrarat collects figures reported by advertising platforms and turns them into reports, dashboards and suggestions. The numbers are reported by the platforms, not by us, and they are not profit or a guarantee of results.',
    accountTitle: 'Your account',
    account: [
      'Enter correct details: your name, a work email you can open, and your WhatsApp number with its country code.',
      'You are responsible for keeping your password private and for everything done through your account.',
      'One account per agency. Do not share sign-in details; invite your team from inside the product instead.'
    ],
    approvalTitle: 'Approval',
    approval: 'New accounts are reviewed by the platform owner before they are activated. Until then the account stays on the waiting page and can sign in but cannot use the product.',
    priceTitle: 'Plans and payment',
    price: 'Prices are shown on the plans page in Egyptian pounds, monthly or yearly, before any discount code you enter. A subscription starts after the owner approves the account and confirms the amount. You can cancel at any time; the cancellation takes effect at the end of the paid period, and paid periods are not refunded unless the law requires it.',
    useTitle: 'Acceptable use',
    use: [
      'Do not resell, sublicense or rebrand the product without a written agreement.',
      'Do not scrape the product, overload it, or try to reach accounts and data that are not yours.',
      'Do not use it to break the law or the terms of the advertising platforms you connect.'
    ],
    ipTitle: 'Ownership',
    ip: 'The product, its code and its design belong to the platform owner. The data of your own accounts and campaigns stays yours; you give us permission to process it to run the product for you.',
    availabilityTitle: 'Availability and changes',
    availability: 'We work to keep the product available, but it may stop for maintenance or because a connected platform changes or blocks its interface. We may add, change or remove features, and we will announce changes that affect a paid plan before they take effect.',
    liabilityTitle: 'Limits of liability',
    liability: 'The product is provided as it is. Advertising decisions you take based on it are yours. To the extent the law allows, we are not liable for lost profit or indirect losses, and our total liability is limited to what you paid us in the three months before the claim.',
    endTitle: 'Ending the account',
    end: 'You can ask us to close your account at any time. We can suspend or close an account that breaks these terms or is used for fraud, after warning you where that is possible.',
    lawTitle: 'Governing law',
    law: 'These terms are governed by the laws of the Arab Republic of Egypt, and its courts have jurisdiction over any dispute.',
    contact: 'Questions about these terms? Message us on WhatsApp at +20 105 537 0118.'
  },
  ar: {
    dir: 'rtl', switchTo: 'English', back: 'رجوع للموقع', privacy: 'سياسة الخصوصية',
    title: 'شروط الاستخدام',
    updated: 'آخر تحديث: 5 ديسمبر 2026.',
    intro: 'الشروط دي بتنظّم استخدامك لمنصة قرارات لتحليلات الإعلانات. إنشاء حساب أو استخدام المنصة يعني إنك موافق عليها.',
    serviceTitle: 'الخدمة',
    service: 'قرارات بتجمع الأرقام اللي المنصات الإعلانية بتبلّغها وبتحدّثها، وبتعمل منها تقارير ولوحات ومقترحات. الأرقام مبلَّغ عنها من المنصات مش مننا، وهي مش أرباح ولا ضمان لنتيجة.',
    accountTitle: 'حسابك',
    account: [
      'اكتب بيانات صحيحة: اسمك، بريد عمل تقدر تفتحه، ورقم واتساب برقم الدولة.',
      'إنت مسؤول عن الحفاظ على سرية كلمة السر وعن كل اللي بيتم من خلال حسابك.',
      'حساب واحد لكل وكالة. متشاركش بيانات الدخول؛ اعزم فريقك من داخل المنصة.'
    ],
    approvalTitle: 'الموافقة',
    approval: 'الحسابات الجديدة بيراجعها مسؤول المنصة قبل تفعيلها. لحد ساعتها الحساب بيفضل في صفحة الانتظار، ويقدر يسجّل الدخول لكن مش هيقدر يستخدم المنصة.',
    priceTitle: 'الباقات والدفع',
    price: 'الأسعار معروضة في صفحة الباقات بالجنيه المصري، شهري أو سنوي، قبل أي كود خصم تدخله. الاشتراك بيبدأ بعد موافقة المسؤول وتأكيد المبلغ. تقدر تلغي في أي وقت؛ الإلغاء بيسري في نهاية الفترة المدفوعة، والفترات المدفوعة مش بترجع إلا لو القانون بيطلب كده.',
    useTitle: 'الاستخدام المقبول',
    use: [
      'ممنوع إعادة بيع المنصة أو ترخيصها من الباطن أو إعادة تسميتها من غير اتفاق مكتوب.',
      'ممنوع استخراج البيانات آليًا بشكل مفرط أو تحميل المنصة فوق طاقتها أو محاولة الوصول لحسابات وبيانات مش بتاعتك.',
      'ممنوع استخدامها في مخالفة القانون أو شروط المنصات الإعلانية اللي تربطها.'
    ],
    ipTitle: 'الملكية',
    ip: 'المنصة والكود والتصميم ملك لصاحب المنصة. بيانات حساباتك وحملاتك بتفضل ملكك، وإنت بتدينا إذن بمعالجتها عشان نشغّل المنصة ليك.',
    availabilityTitle: 'التوفر والتغييرات',
    availability: 'بنسعى إن المنصة تفضل شغالة، بس ممكن تتوقف للصيانة أو لأن منصة مربوطة غيّرت واجهتها أو حجبته. ممكن نضيف أو نغيّر أو نشيل خصائص، وهنعلن أي تغيير بيأثر على باقة مدفوعة قبل ما يسري.',
    liabilityTitle: 'حدود المسؤولية',
    liability: 'المنصة بتقدَّم كما هي. قراراتك الإعلانية اللي بتاخدها بناءً عليها مسؤوليتك. وفي حدود اللي القانون بيسمح بيه، مش مسؤولين عن خسارة الأرباح أو الخسائر غير المباشرة، ومسؤوليتنا الإجمالية محدودة بالمبلغ اللي دفعته لنا في التلات شهور اللي قبل المطالبة.',
    endTitle: 'إنهاء الحساب',
    end: 'تقدر تطلب نقفل حسابك في أي وقت. وإحنا نقدر نوقف أو نقفل حساب بيخالف الشروط دي أو بيُستخدم في نصب، بعد تحذيرك لو ده ممكن.',
    lawTitle: 'القانون الحاكم',
    law: 'الشروط دي محكومة بقوانين جمهورية مصر العربية، ومحاكمها هي المختصة بأي نزاع.',
    contact: 'لو عندك سؤال عن الشروط دي، كلّمنا على واتساب 010555370118.'
  }
};

/** Public terms of use for the Qarrarat product. */
@Component({
  selector: 'app-terms',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="wrap" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="top">
        <a routerLink="/">{{ t().back }}</a>
        <span class="links">
          <a routerLink="/privacy">{{ t().privacy }}</a>
          <button type="button" class="link" (click)="toggle()">{{ t().switchTo }}</button>
        </span>
      </div>
      <h1>{{ t().title }}</h1>
      <p class="small">{{ t().updated }}</p>
      <p>{{ t().intro }}</p>

      <h2>{{ t().serviceTitle }}</h2>
      <p>{{ t().service }}</p>

      <h2>{{ t().accountTitle }}</h2>
      <ul>@for (i of t().account; track i) { <li>{{ i }}</li> }</ul>

      <h2>{{ t().approvalTitle }}</h2>
      <p>{{ t().approval }}</p>

      <h2>{{ t().priceTitle }}</h2>
      <p>{{ t().price }}</p>

      <h2>{{ t().useTitle }}</h2>
      <ul>@for (i of t().use; track i) { <li>{{ i }}</li> }</ul>

      <h2>{{ t().ipTitle }}</h2>
      <p>{{ t().ip }}</p>

      <h2>{{ t().availabilityTitle }}</h2>
      <p>{{ t().availability }}</p>

      <h2>{{ t().liabilityTitle }}</h2>
      <p>{{ t().liability }}</p>

      <h2>{{ t().endTitle }}</h2>
      <p>{{ t().end }}</p>

      <h2>{{ t().lawTitle }}</h2>
      <p>{{ t().law }}</p>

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
    .small { color: #667085; font-size: 14px; margin-top: 20px; }
  `]
})
export class TermsComponent {
  readonly lang = signal<Lang>('en');
  readonly t = computed(() => TEXT[this.lang()]);

  toggle(): void { this.lang.update((l) => (l === 'en' ? 'ar' : 'en')); }
}
