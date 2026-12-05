import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlanRow, PlansService } from '../../core/services/plans.service';
import { DEMO_CONTACT_URL, Lang, PLANS, ANNUAL_MONTHS, CURRENCY } from '../landing/landing.content';

type Copy = {
  dir: 'ltr' | 'rtl';
  title: string;
  sub: string;
  monthly: string;
  yearly: string;
  yearlyHint: string;
  perMonth: string;
  perYear: string;
  choose: string;
  contact: string;
  featured: string;
  custom: string;
  perWorkspace: string;
  compareTitle: string;
  faqTitle: string;
  discountNote: string;
  back: string;
  signIn: string;
  switchTo: string;
  columns: { workspaces: string; seats: string; platforms: string; credits: string; accounts: string; branding: string; reports: string };
  faq: { q: string; a: string }[];
  unlimited: string;
  included: string;
  who: Record<string, string>;
};

const T: Record<Lang, Copy> = {
  ar: {
    dir: 'rtl',
    title: 'خطط قرارات',
    sub: 'اختر الخطة اللي تناسب عدد عملائك وفريقك. الدفع شهري أو سنوي (ادفع 10 أشهر واحصل على 12). التفعيل بعد التواصل على واتساب.',
    monthly: 'شهريًا', yearly: 'سنويًا', yearlyHint: 'ادفع 10 أشهر واحصل على 12',
    perMonth: 'في الشهر', perYear: 'في السنة', choose: 'اختر هذه الخطة', contact: 'تواصل معنا',
    featured: 'الأكثر اختيارًا', custom: 'سعر مخصص', perWorkspace: 'لكل مساحة عمل',
    compareTitle: 'مقارنة المزايا', faqTitle: 'أسئلة شائعة',
    discountNote: 'عندك كود خصم؟ تكتبه في خطوة التسجيل ويظهر لك السعر بعد الخصم قبل ما ترسل الطلب.',
    back: 'الرئيسية', signIn: 'تسجيل الدخول', switchTo: 'English',
    columns: { workspaces: 'مساحات العملاء', seats: 'مقاعد الفريق', platforms: 'منصات إعلانية', credits: 'رصيد الذكاء الاصطناعي', accounts: 'حسابات إعلانية', branding: 'إخفاء شعار قرارات', reports: 'تقرير العميل و PDF' },
    faq: [
      { q: 'إزاي بدفع؟', a: 'بعد ما ترسل الطلب، بنتواصل معك على واتساب وندفع مع بعض، وبعدها بنفعّل الحساب بالخطة والمدة.' },
      { q: 'أقدر أغيّر الخطة بعدين؟', a: 'أيوه. كلّمنا على واتساب ونغيّر الخطة والمدة، والحساب بيفضل شغال.' },
      { q: 'الأسعار شاملة الضريبة؟', a: 'الأسعار بالجنيه المصري، وأي ضريبة أو اتفاق خاص بنوضحه وقت الاشتراك.' },
      { q: 'إيه اللي بيحصل لو الخطة خلصت؟', a: 'الحساب بيقف تلقائيًا في نهاية المدة، وكلّمنا ونجدده.' },
    ],
    unlimited: 'غير محدود', included: 'متاح',
    who: {
      trial: 'تجربة 3 أيام: مساحة عميل واحدة ورصيد ذكاء اصطناعي محدود قبل الاشتراك.',
      starter: 'وكالة صغيرة تبدأ مع أول عملائها، تحتاج لوحة واحدة وتقارير واضحة.',
      growth: 'وكالة في مرحلة النمو: عملاء أكثر ومساحات عمل أوسع بنفس البساطة.',
      agency: 'وكالة تدير عدة عملاء وتقدّم لهم تقارير بهوية وكالتها.',
      pro: 'وكالة كبيرة بعملاء وفريق أكبر تحتاج رصيد ذكاء اصطناعي أعلى.',
      enterprise: 'مؤسسات واحتياجات خاصة، بعدد عملاء ونطاق خدمة متفق عليه.',
    },
  },
  en: {
    dir: 'ltr',
    title: 'Qarrarat plans',
    sub: 'Pick the plan that fits your clients and team. Pay monthly or yearly (pay 10 months, get 12). Activation follows a WhatsApp conversation.',
    monthly: 'Monthly', yearly: 'Yearly', yearlyHint: 'Pay 10 months, get 12',
    perMonth: 'per month', perYear: 'per year', choose: 'Choose this plan', contact: 'Contact us',
    featured: 'Most chosen', custom: 'Custom price', perWorkspace: 'per client workspace',
    compareTitle: 'What each plan includes', faqTitle: 'Common questions',
    discountNote: 'Have a discount code? Enter it during signup and the discounted price shows before you send the request.',
    back: 'Home', signIn: 'Sign in', switchTo: 'العربية',
    columns: { workspaces: 'Client workspaces', seats: 'Team seats', platforms: 'Ad platforms', credits: 'AI credits / month', accounts: 'Ad accounts', branding: 'Hide Qarrarat branding', reports: 'Client report link and PDF' },
    faq: [
      { q: 'How do I pay?', a: 'After you send the request we talk on WhatsApp, complete the payment, and the account is activated with the plan and period.' },
      { q: 'Can I change the plan later?', a: 'Yes. Message us and we change the plan and period; the account keeps working.' },
      { q: 'Are prices inclusive of tax?', a: 'Prices are in Egyptian pounds; any tax or special agreement is stated at subscription time.' },
      { q: 'What happens when the period ends?', a: 'The account stops automatically at the end of the paid period; message us to renew.' },
    ],
    unlimited: 'Unlimited', included: 'Included',
    who: {
      trial: 'A 3-day trial: one client workspace and a small AI credit budget before subscribing.',
      starter: 'A small agency starting with its first clients: one dashboard and clear reports.',
      growth: 'An agency growing: more clients and wider workspaces without extra complexity.',
      agency: 'An agency running several clients and reporting to them under its own brand.',
      pro: 'A larger agency with more clients and a bigger team that needs more AI credits.',
      enterprise: 'Organizations with special needs, on an agreed number of clients and scope.',
    },
  },
};

/** A page of its own so the plan cards have room: cards, a comparison table and short answers. */
@Component({
  selector: 'app-plans',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page" [attr.lang]="lang()" [attr.dir]="t().dir">
      <header class="bar">
        <a routerLink="/" class="home">قرارات</a>
        <nav>
          <a routerLink="/">{{ t().back }}</a>
          <a routerLink="/login">{{ t().signIn }}</a>
          <button type="button" class="langsw" (click)="toggleLang()">{{ t().switchTo }}</button>
        </nav>
      </header>

      <main>
        <section class="intro">
          <h1>{{ t().title }}</h1>
          <p>{{ t().sub }}</p>
          <div class="toggle" role="group">
            <button type="button" [class.on]="!yearly()" (click)="yearly.set(false)">{{ t().monthly }}</button>
            <button type="button" [class.on]="yearly()" (click)="yearly.set(true)">{{ t().yearly }}</button>
            <em>{{ t().yearlyHint }}</em>
          </div>
        </section>

        <section class="grid">
          @for (p of cards(); track p.key) {
            <article class="card" [class.feat]="p.featured">
              @if (p.featured) { <span class="badge">{{ t().featured }}</span> }
              <h2>{{ p.name }}</h2>
              @if (p.who) { <p class="who">{{ p.who }}</p> }
              <div class="price">
                @if (p.amount !== null) {
                  <b>{{ p.amount | number }}</b><span class="cur">{{ cur() }}</span>
                  <small>{{ yearly() ? t().perYear : t().perMonth }}</small>
                } @else {
                  <b class="cu">{{ t().custom }}</b>
                }
              </div>
              @if (p.perWs !== null) { <p class="pw">≈ {{ p.perWs | number:'1.0-0' }} {{ cur() }} {{ t().perWorkspace }}</p> }
              <ul>
                @for (g of p.gives; track $index) { <li><span class="tick">✓</span>{{ g }}</li> }
              </ul>
              <div class="cta">
                @if (p.contactOnly) {
                  <a class="btn" [href]="contactUrl" target="_blank" rel="noopener">{{ t().contact }}</a>
                } @else {
                  <a class="btn solid" [routerLink]="['/register']" [queryParams]="{ plan: p.key }">{{ t().choose }}</a>
                }
              </div>
            </article>
          }
        </section>

        <section class="compare">
          <h2>{{ t().compareTitle }}</h2>
          <div class="tablewrap">
            <table>
              <thead>
                <tr>
                  <th></th>
                  @for (p of cards(); track p.key) { <th [class.feat]="p.featured">{{ p.name }}</th> }
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.key) {
                  <tr>
                    <th scope="row">{{ row.label }}</th>
                    @for (v of row.values; track $index) { <td>{{ v }}</td> }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="note">{{ t().discountNote }}</p>
        </section>

        <section class="faq">
          <h2>{{ t().faqTitle }}</h2>
          @for (f of t().faq; track $index) {
            <details>
              <summary>{{ f.q }}</summary>
              <p>{{ f.a }}</p>
            </details>
          }
        </section>
      </main>
    </div>
  `,
  styles: [`
    .page { min-height: 100vh; background: #171A4A; color: #F2F3FA; font-family: 'Readex Pro', 'Segoe UI', Tahoma, sans-serif; line-height: 1.7; }
    .page[lang='en'] { font-family: 'Space Grotesk', 'Segoe UI', system-ui, sans-serif; }
    .bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 5vw; border-bottom: 1px solid rgba(242,243,250,.14); position: sticky; top: 0; background: #171A4A; z-index: 5; }
    .home { font-family: 'Readex Pro', sans-serif; font-weight: 800; font-size: 20px; color: #C9F26B; text-decoration: none; }
    nav { display: flex; align-items: center; gap: 16px; font-size: 14px; }
    nav a { color: #B9BDD6; text-decoration: none; }
    .langsw { background: none; border: 0; color: #B9BDD6; cursor: pointer; font: inherit; }
    main { padding: 0 5vw 80px; }
    .intro { text-align: center; padding: 56px 0 24px; }
    .intro h1 { font-family: 'Readex Pro', sans-serif; font-size: clamp(26px, 4vw, 40px); margin: 0 0 12px; }
    .intro p { color: #B9BDD6; max-width: 640px; margin: 0 auto 22px; }
    .toggle { display: inline-flex; gap: 6px; align-items: center; background: rgba(242,243,250,.08); border: 1px solid rgba(242,243,250,.18); border-radius: 99px; padding: 4px; }
    .toggle button { border: 0; background: none; color: #B9BDD6; padding: 8px 18px; border-radius: 99px; cursor: pointer; font: inherit; }
    .toggle button.on { background: #C9F26B; color: #0E1030; font-weight: 700; }
    .toggle em { font-style: normal; font-size: 12px; color: #B9BDD6; padding-inline: 10px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; align-items: stretch; margin-top: 24px; }
    .card { position: relative; display: flex; flex-direction: column; gap: 10px; background: #0E1030; border: 1px solid rgba(242,243,250,.18); border-radius: 16px; padding: 26px 22px; }
    .card.feat { border-color: #C9F26B; box-shadow: 0 10px 40px rgba(201,242,107,.18); }
    .badge { position: absolute; top: -12px; inset-inline-start: 20px; background: #C9F26B; color: #0E1030; font-size: 12px; font-weight: 800; padding: 4px 12px; border-radius: 99px; }
    .card h2 { font-size: 20px; margin: 6px 0 0; }
    .who { color: #B9BDD6; font-size: 14px; margin: 0; min-height: 42px; }
    .price { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
    .price b { font-size: 30px; color: #F2F3FA; }
    .price b.cu { font-size: 22px; }
    .cur { color: #C9F26B; font-weight: 700; }
    .price small { color: #B9BDD6; font-size: 13px; }
    .pw { color: #B9BDD6; font-size: 12px; margin: 0; }
    ul { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 8px; font-size: 14px; flex: 1; }
    ul li { display: flex; gap: 8px; align-items: flex-start; color: #E4E6F3; }
    .tick { color: #C9F26B; font-weight: 800; }
    .cta { margin-top: 16px; }
    .btn { display: block; text-align: center; border: 1px solid rgba(242,243,250,.4); border-radius: 99px; padding: 11px 18px; color: #F2F3FA; text-decoration: none; font-weight: 700; font-size: 14px; transition: background .2s, border-color .2s, color .2s; }
    .btn:hover { background: rgba(242,243,250,.12); border-color: #F2F3FA; }
    .btn.solid { background: #C9F26B; border-color: #C9F26B; color: #0E1030; }
    .btn.solid:hover { background: #D6F78F; border-color: #D6F78F; color: #0E1030; }
    .card.feat .btn.solid { box-shadow: 0 0 0 3px rgba(201,242,107,.22); }
    .compare, .faq { margin-top: 64px; }
    .compare h2, .faq h2 { font-size: 22px; margin: 0 0 16px; }
    .tablewrap { overflow-x: auto; border: 1px solid rgba(242,243,250,.18); border-radius: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 560px; }
    th, td { padding: 12px 14px; text-align: start; border-bottom: 1px solid rgba(242,243,250,.1); }
    thead th { background: rgba(242,243,250,.06); font-weight: 700; }
    thead th.feat { color: #C9F26B; }
    tbody th { color: #B9BDD6; font-weight: 600; }
    .note { margin-top: 14px; color: #B9BDD6; font-size: 14px; }
    details { border-bottom: 1px solid rgba(242,243,250,.14); padding: 12px 0; }
    summary { cursor: pointer; font-weight: 700; }
    details p { color: #B9BDD6; margin: 8px 0 0; font-size: 14px; }
  `]
})
export class PlansComponent {
  private readonly plansService = inject(PlansService);

  readonly lang = signal<Lang>((localStorage.getItem('q-lang') as Lang) === 'en' ? 'en' : 'ar');
  readonly t = computed(() => T[this.lang()]);
  readonly cur = computed(() => CURRENCY[this.lang()]);
  readonly yearly = signal(false);
  readonly contactUrl = DEMO_CONTACT_URL;

  constructor() {
    this.plansService.load();
  }

  /** Rows from the admin catalogue, with the shipped copy as the fallback when the API is not reachable. */
  private rowsSource(): PlanRow[] {
    const catalog = this.plansService.catalog();
    if (catalog && catalog.length) return catalog;
    return PLANS.map((p) => ({
      key: p.key,
      label_ar: p.key,
      label_en: p.key,
      price_egp: p.monthly,
      yearly_price_egp: p.monthly === null ? null : p.monthly * ANNUAL_MONTHS,
      workspaces: p.workspaces,
      seats: p.seats,
      platforms: p.platforms,
      ai_credits: p.credits,
      max_ad_accounts: null,
      features_ar: [],
      features_en: [],
      is_featured: p.featured,
    }));
  }

  readonly cards = computed(() => {
    const lang = this.lang();
    const yearly = this.yearly();
    return this.rowsSource().map((r) => {
      const amount = yearly ? r.yearly_price_egp : r.price_egp;
      const features = lang === 'ar' ? r.features_ar : r.features_en;
      return {
        key: r.key,
        name: lang === 'ar' ? r.label_ar : r.label_en,
        who: this.t().who[r.key] ?? '',
        gives: features.length ? features : [],
        featured: r.is_featured,
        amount,
        perWs: r.price_egp !== null && r.workspaces ? r.price_egp / r.workspaces : null,
        contactOnly: r.price_egp === null,
      };
    });
  });

  readonly rows = computed(() => {
    const c = this.t().columns;
    const plans = this.rowsSource();
    const value = (v: number | null) => (v === null ? this.t().unlimited : String(v));
    return [
      { key: 'workspaces', label: c.workspaces, values: plans.map((p) => value(p.workspaces)) },
      { key: 'seats', label: c.seats, values: plans.map((p) => value(p.seats)) },
      { key: 'platforms', label: c.platforms, values: plans.map((p) => value(p.platforms)) },
      { key: 'credits', label: c.credits, values: plans.map((p) => value(p.ai_credits)) },
      { key: 'accounts', label: c.accounts, values: plans.map((p) => value(p.max_ad_accounts)) },
      { key: 'reports', label: c.reports, values: plans.map(() => this.t().included) },
    ];
  });

  toggleLang(): void {
    const next: Lang = this.lang() === 'ar' ? 'en' : 'ar';
    localStorage.setItem('q-lang', next);
    this.lang.set(next);
  }
}
