import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';

interface Totals { spend: number | null; impressions: number | null; clicks: number | null; conversions: number | null; conversion_value: number | null; }
interface Platform { provider: string; status: string; days_with_data: number; first_date: string | null; last_date: string | null; totals_by_currency: Record<string, Totals>; totals_status: string; gaps: string[]; }
interface Budget { monthly_cap: number; currency: string; warn_percent: number; month_to_date: { spend: number; other_currencies: string[] }; alerts: { kind: string; at: string }[]; }
interface Report { client: { name: string }; start_date: string; end_date: string; days: number; platforms: Platform[]; note: string; budget: Budget | null; }

const PROVIDER_AR: Record<string, string> = { meta: 'ميتا (فيسبوك وإنستغرام)', google: 'إعلانات جوجل', tiktok: 'إعلانات تيك توك', snapchat: 'إعلانات سناب شات', x: 'إعلانات إكس' };

/** Arabic report for one client plus budget status and alerts. Everything shown is a recorded figure; a missing number is "غير متاح", never zero. */
@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <section class="rep" dir="rtl" lang="ar">
      <h2>تقرير العميل</h2>
      <div class="bar no-print">
        <select name="client" [ngModel]="clientId()" (ngModelChange)="pick($event)">
          <option [ngValue]="null">اختر العميل</option>
          @for (c of workspace.clients(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
        </select>
        @for (n of [7, 30, 90]; track n) { <button type="button" [class.on]="days() === n" (click)="setDays(n)">آخر {{ n }} يوم</button> }
        <button type="button" (click)="print()" [disabled]="!report()">طباعة / PDF</button>
      </div>

      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      @if (report(); as r) {
        <h3 data-test="title">{{ r.client.name }}: تقرير الإعلانات</h3>
        <p class="muted"><bdi dir="ltr">{{ r.start_date }}</bdi> إلى <bdi dir="ltr">{{ r.end_date }}</bdi></p>

        <section class="box" data-test="budget">
          <h4>ميزانية الشهر</h4>
          @if (r.budget; as b) {
            <p>الصرف المسجل هذا الشهر: <strong><bdi dir="ltr">{{ fmt(b.month_to_date.spend) }} {{ b.currency }}</bdi></strong> من سقف <bdi dir="ltr">{{ fmt(b.monthly_cap) }} {{ b.currency }}</bdi> ({{ pct(b) }}%).</p>
            <div class="meter" [class.warn]="pct(b) >= b.warn_percent" [class.over]="pct(b) >= 100"><span [style.width.%]="min100(pct(b))"></span></div>
            @if (b.month_to_date.other_currencies.length) { <p class="gap">يوجد صرف بعملات أخرى ({{ b.month_to_date.other_currencies.join('، ') }}) لا يدخل في الحساب ولا يتم تحويله.</p> }
            @for (a of b.alerts; track a.kind) { <p class="alert">{{ a.kind === 'cap' ? 'تم الوصول إلى سقف الميزانية' : 'تم تجاوز حد التنبيه (' + b.warn_percent + '%)' }}</p> }
          } @else { <p class="muted">لم يتم تحديد سقف ميزانية لهذا العميل.</p> }
          @if (canManage) {
            <form class="rule no-print" (ngSubmit)="saveRule()">
              <input name="cap" type="number" min="1" [(ngModel)]="cap" placeholder="السقف الشهري" />
              <input name="cur" [(ngModel)]="cur" maxlength="3" placeholder="العملة (EGP)" />
              <input name="warn" type="number" min="1" max="99" [(ngModel)]="warn" placeholder="تنبيه عند %" />
              <button type="submit" [disabled]="busy() || !cap || cur.length !== 3">حفظ السقف</button>
              @if (r.budget) { <button type="button" (click)="removeRule()" [disabled]="busy()">حذف السقف</button> }
            </form>
          }
        </section>

        <section class="box no-print" data-test="schedule">
          <h4>التقرير المجدول</h4>
          @if (schedule(); as sc) { <p>يصلك إشعار «التقرير جاهز» داخل المنصة {{ sc.frequency === 'monthly' ? 'كل شهر' : 'كل أسبوع' }} (تقرير آخر {{ sc.days }} يوم). الموعد القادم: <bdi dir="ltr">{{ sc.next_run_at.slice(0, 10) }}</bdi></p> }
          @else { <p class="muted">لا يوجد جدول لهذا العميل.</p> }
          @if (canManage) {
            <form class="rule" (ngSubmit)="saveSchedule()">
              <select name="freq" [(ngModel)]="freq"><option value="weekly">أسبوعي</option><option value="monthly">شهري</option></select>
              <select name="sdays" [(ngModel)]="sdays"><option [ngValue]="7">آخر 7 يوم</option><option [ngValue]="30">آخر 30 يوم</option><option [ngValue]="90">آخر 90 يوم</option></select>
              <button type="submit" [disabled]="busy()">حفظ الجدول</button>
              @if (schedule()) { <button type="button" (click)="removeSchedule()" [disabled]="busy()">إلغاء الجدول</button> }
            </form>
          }
        </section>

        @for (p of r.platforms; track p.provider) {
          <section class="box">
            <h4>{{ label(p.provider) }}</h4>
            @if (p.status === 'connected_no_data') { <p>مربوط. لا توجد بيانات مسجلة في هذه الفترة.</p> }
            @else if (p.totals_status !== 'available') { <p>تم حجب الإجماليات لهذه المنصة لأن سجلاتها متعارضة. لا يتم تقدير أي رقم.</p> }
            @else {
              @for (cur of currencies(p); track cur) {
                <table>
                  <caption>الإجماليات بعملة {{ cur }} ({{ p.days_with_data }} يوم فيه بيانات)</caption>
                  <tbody>
                    <tr><th>الصرف</th><td>{{ show(p.totals_by_currency[cur].spend) }}</td></tr>
                    <tr><th>مرات الظهور</th><td>{{ show(p.totals_by_currency[cur].impressions) }}</td></tr>
                    <tr><th>النقرات</th><td>{{ show(p.totals_by_currency[cur].clicks) }}</td></tr>
                    <tr><th>التحويلات</th><td>{{ show(p.totals_by_currency[cur].conversions) }}</td></tr>
                    <tr><th>قيمة التحويلات</th><td>{{ show(p.totals_by_currency[cur].conversion_value) }}</td></tr>
                  </tbody>
                </table>
              }
            }
          </section>
        } @empty { <p class="muted">لا توجد منصات مربوطة بعد.</p> }
        <p class="muted small">الأرقام مسجلة من المنصات كما هي ولا يتم تقدير أي رقم. "غير متاح" تعني أن المنصة لم تُبلغ عن الرقم وليست صفراً.</p>

        <div class="share no-print">
          <button type="button" (click)="copy()" data-test="copy">نسخ ملخص نصي</button>
          <a [href]="waLink()" target="_blank" rel="noopener" data-test="wa">فتح واتساب بالملخص</a>
          @if (copied()) { <span class="muted">تم النسخ</span> }
        </div>
      }

      <p class="no-print"><a routerLink="/notifications">الانتقال إلى الإشعارات</a></p>
    </section>
  `,
  styles: [`
    .rep { max-width: 820px; display: grid; gap: 10px; line-height: 1.8; }
    .bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .bar button.on { background: #1d4ed8; color: #fff; }
    .box { border: 1px solid #e4e7ec; border-radius: 10px; padding: 12px; }
    h2, h3, h4 { margin: 4px 0; }
    table { border-collapse: collapse; width: 100%; }
    caption { text-align: start; font-size: 13px; opacity: .7; }
    th, td { text-align: start; padding: 6px 8px; border-bottom: 1px solid #e4e7ec; }
    .meter { height: 10px; background: #eaecf0; border-radius: 6px; overflow: hidden; }
    .meter span { display: block; height: 100%; background: #16a34a; }
    .meter.warn span { background: #f59e0b; }
    .meter.over span { background: #dc2626; }
    .rule { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .rule input { width: 120px; }
    .alert, .gap { color: #b54708; margin: 4px 0; }
    .al { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-bottom: 1px solid #e4e7ec; }
    .al.read { opacity: .55; }
    .share { display: flex; gap: 12px; align-items: center; }
    .muted { opacity: .7; margin: 0; } .small { font-size: 12px; } .err { color: #b42318; }
    @media print { .no-print { display: none !important; } }
  `]
})
export class ReportsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(ClientWorkspaceService);
  get canManage(): boolean { return this.auth.hasPermission('manage-accounts'); }
  readonly clientId = signal<number | null>(null);
  readonly days = signal(30);
  readonly report = signal<Report | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly copied = signal(false);
  readonly summary = computed(() => this.buildSummary());
  cap: number | null = null;
  cur = 'EGP';
  warn = 80;

  readonly schedule = signal<{ frequency: string; days: number; next_run_at: string } | null>(null);
  freq = 'weekly';
  sdays = 7;
  private readonly route = inject(ActivatedRoute);

  ngOnInit(): void {
    this.workspace.load();
    const q = Number(this.route.snapshot.queryParamMap.get('client'));
    const d = Number(this.route.snapshot.queryParamMap.get('days'));
    if (d === 7 || d === 30 || d === 90) { this.days.set(d); }
    if (q > 0) { this.pick(q); }
  }

  loadSchedule(): void {
    const id = this.clientId();
    if (id === null) { this.schedule.set(null); return; }
    this.http.get<{ data: { frequency: string; days: number; next_run_at: string } | null }>(`/api/v1/clients/${id}/report-schedule`).subscribe({
      next: (r) => { this.schedule.set(r.data); if (r.data) { this.freq = r.data.frequency; this.sdays = r.data.days; } },
      error: () => this.schedule.set(null),
    });
  }
  saveSchedule(): void {
    this.busy.set(true);
    this.http.put(`/api/v1/clients/${this.clientId()}/report-schedule`, { frequency: this.freq, days: this.sdays }).subscribe({ next: () => { this.busy.set(false); this.loadSchedule(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || 'لم يتم حفظ الجدول.'); } });
  }
  removeSchedule(): void {
    this.busy.set(true);
    this.http.delete(`/api/v1/clients/${this.clientId()}/report-schedule`).subscribe({ next: () => { this.busy.set(false); this.loadSchedule(); }, error: () => this.busy.set(false) });
  }

  label(p: string): string { return PROVIDER_AR[p] ?? p; }
  currencies(p: Platform): string[] { return Object.keys(p.totals_by_currency).sort(); }
  show(v: number | null): string { return v === null || v === undefined ? 'غير متاح' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  fmt(v: number): string { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  pct(b: Budget): number { return b.monthly_cap > 0 ? Math.round((b.month_to_date.spend / b.monthly_cap) * 100) : 0; }
  min100(n: number): number { return Math.min(100, n); }
  print(): void { window.print(); }

  pick(id: number | null): void { this.clientId.set(id); this.load(); this.loadSchedule(); }
  setDays(n: number): void { this.days.set(n); this.load(); }

  load(): void {
    const id = this.clientId();
    this.error.set('');
    if (id === null) { this.report.set(null); return; }
    this.http.get<{ data: Report }>(`/api/v1/clients/${id}/report?days=${this.days()}`).subscribe({
      next: (res) => {
        this.report.set(res.data);
        this.cap = res.data.budget?.monthly_cap ?? null; this.cur = res.data.budget?.currency ?? 'EGP'; this.warn = res.data.budget?.warn_percent ?? 80;
      },
      error: () => this.error.set('تعذر تحميل التقرير.'),
    });
  }

  private done = { next: () => { this.busy.set(false); this.load(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || 'لم يتم حفظ التغيير.'); } };

  saveRule(): void {
    this.busy.set(true);
    this.http.put(`/api/v1/clients/${this.clientId()}/alert-rule`, { monthly_cap: this.cap, currency: this.cur.toUpperCase(), warn_percent: this.warn || 80 }).subscribe(this.done);
  }
  removeRule(): void { this.busy.set(true); this.http.delete(`/api/v1/clients/${this.clientId()}/alert-rule`).subscribe(this.done); }

  private buildSummary(): string {
    const r = this.report();
    if (!r) { return ''; }
    const lines = [`تقرير ${r.client.name} (${r.start_date} إلى ${r.end_date})`];
    for (const p of r.platforms) {
      if (p.totals_status !== 'available') { lines.push(`${this.label(p.provider)}: لا توجد أرقام مؤكدة`); continue; }
      for (const c of this.currencies(p)) { const t = p.totals_by_currency[c]; lines.push(`${this.label(p.provider)} (${c}): الصرف ${this.show(t.spend)}، النقرات ${this.show(t.clicks)}، التحويلات ${this.show(t.conversions)}`); }
    }
    if (r.budget) { lines.push(`الميزانية: ${this.fmt(r.budget.month_to_date.spend)} من ${this.fmt(r.budget.monthly_cap)} ${r.budget.currency} (${this.pct(r.budget)}%)`); }
    return lines.join('\n');
  }

  waLink(): string { return 'https://wa.me/?text=' + encodeURIComponent(this.summary()); }
  copy(): void {
    navigator.clipboard?.writeText(this.summary()).then(() => { this.copied.set(true); setTimeout(() => this.copied.set(false), 2500); }, () => this.error.set('تعذر النسخ، انسخ النص يدوياً.'));
  }
}
