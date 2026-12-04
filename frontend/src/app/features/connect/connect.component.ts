import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';

interface ConnectInfo { client: string; agency: string | null; branding?: { agency_name: string | null; logo_url: string | null; brand_color: string | null; show_powered_by: boolean }; expires_at: string; connect_available: boolean; }

/** Public Arabic page behind a client connect link. It explains the steps; it never asks for a password or token. */
@Component({
  selector: 'app-connect',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="box" dir="rtl" lang="ar">
      @if (state() === 'loading') { <p>جاري التحميل...</p> }
      @if (state() === 'missing') { <h1>الرابط غير صالح</h1><p data-test="missing">هذا الرابط غير صالح أو تم استبداله. اطلب من الوكالة رابطاً جديداً.</p> }
      @if (state() === 'expired') { <h1>انتهت صلاحية الرابط</h1><p data-test="expired">هذا الرابط انتهت مدته. اطلب من الوكالة رابطاً جديداً وسيصلك في دقيقة.</p> }
      @if (state() === 'ready' && info(); as i) {
        @if (i.branding?.logo_url) { <img class="logo" [src]="i.branding?.logo_url" alt="" data-test="logo" /> }
        <h1 [style.color]="i.branding?.brand_color || null">ربط حساباتك الإعلانية</h1>
        <p>مرحباً <bdi>{{ i.client }}</bdi>. <bdi>{{ i.branding?.agency_name || i.agency || 'وكالتك' }}</bdi> تطلب منك ربط حساباتك الإعلانية بمنصة قرارات حتى تتمكن من عرض أرقام حملاتك وإعداد تقاريرك.</p>
        <h2>الخطوات</h2>
        <ol>
          <li>سجّل الدخول إلى فيسبوك بالحساب الذي يدير صفحتك وحسابك الإعلاني.</li>
          <li>اضغط زر "ربط" واختر الصفحات والحسابات الإعلانية التي توافق عليها فقط.</li>
          <li>تأكد من الصلاحيات المعروضة ثم وافق. ينتهي دورك هنا.</li>
        </ol>
        <h2>ما يمكن للوكالة فعله وما لا يمكنها</h2>
        <ul>
          <li>تقرأ الوكالة أرقام الإعلانات فقط لتقدم لك التقارير.</li>
          <li>لا نطلب كلمة مرور حسابك أبداً ولا نراها.</li>
          <li>تستطيع إلغاء الربط في أي وقت من إعدادات فيسبوك.</li>
        </ul>
        <p class="soon" data-test="soon">زر الربط المباشر بفيسبوك وإنستغرام قيد الإعداد. ستخبرك الوكالة عندما يصبح جاهزاً، ولا حاجة لأي إجراء الآن.</p>
        <p class="small">هذا الرابط صالح حتى <bdi dir="ltr">{{ i.expires_at.slice(0, 10) }}</bdi>.</p>
      }
    </main>
  `,
  styles: [`
    :host { display: block; background: #fff; color: #101828; min-height: 100vh; }
    .box { max-width: 560px; margin: 0 auto; padding: 32px 20px; line-height: 1.8; }
    h1 { font-size: 24px; }
    .logo { max-height: 56px; max-width: 160px; display: block; margin-bottom: 8px; }
    h2 { font-size: 18px; margin-top: 24px; }
    .soon { background: #fffaeb; border: 1px solid #fedf89; padding: 12px; border-radius: 10px; }
    .small { opacity: .65; font-size: 13px; }
  `]
})
export class ConnectComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  readonly state = signal<'loading' | 'ready' | 'missing' | 'expired'>('loading');
  readonly info = signal<ConnectInfo | null>(null);

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    this.http.get<{ data: ConnectInfo }>(`/api/v1/connect/${encodeURIComponent(token)}`).subscribe({
      next: (res) => { this.info.set(res.data); this.state.set('ready'); },
      error: (e) => this.state.set(e?.status === 410 ? 'expired' : 'missing'),
    });
  }
}
