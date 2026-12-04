import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { CoverageResponse, PROVIDER_LABEL, STATUS_LABEL, formatRecordedTotals, syncLine } from './data-coverage';

@Component({
  selector: 'app-data-coverage',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="section-container cov">
      <div class="cov-head">
        <h3 class="cov-title">التقارير المخزنة حسب المنصة</h3>
        <button type="button" class="cov-refresh" (click)="load()">تحديث</button>
      </div>
      @if (state() === 'loading') {
        <p class="cov-msg">جارٍ تحميل حالة التقارير المسحوبة...</p>
      } @else if (state() === 'error') {
        <p class="cov-msg cov-error">تعذّر تحميل حالة التقارير. لا نعرض شيئاً بدل التخمين. اضغط تحديث للمحاولة مجدداً.</p>
      } @else if (data(); as d) {
        <p class="cov-sub">{{ d.start_date }} إلى {{ d.end_date }}. {{ d.note }}</p>
        @if (allEmpty()) {
          <p class="cov-msg">لا توجد منصة مربوطة بعد. اربط حساباً من الأعلى ثم اسحب التقارير.</p>
        }
        <div class="cov-grid">
          @for (p of visible(d.platforms); track p.provider) {
            <div class="cov-card" [attr.data-status]="p.status">
              <div class="cov-card-head">
                <strong>{{ label(p.provider) }}</strong>
                <span class="cov-pill" [class.ok]="p.status === 'data_available'">{{ status(p.status) }}</span>
              </div>
              @if (p.status === 'data_available') {
                <p>{{ p.days_with_data }} يوماً ببيانات مخزنة ({{ p.first_date }} إلى {{ p.last_date }})</p>
                @for (t of totals(p); track t.currency) {
                  <p>{{ t.currency }}: الإنفاق {{ t.spend }}، قيمة النتيجة المُبلَّغ عنها {{ t.value }}</p>
                  <p class="cov-sub">{{ t.note }}</p>
                }
              }
              @for (a of p.accounts; track a.id) {
                <p class="cov-acc">{{ a.name || 'حساب ' + a.id }} ({{ a.currency || 'العملة غير معروفة' }}): {{ sync(a) }}</p>
              }
              @for (g of p.gaps; track g) {
                <p class="cov-gap">{{ g }}</p>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .cov { margin-top: 1.5rem; }
    .cov-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    .cov-title { margin: 0; font-size: 1.1rem; }
    .cov-refresh { border: 1px solid var(--border-color, #d0d5dd); background: transparent; border-radius: 8px; padding: .35rem .8rem; cursor: pointer; }
    .cov-sub, .cov-msg { color: var(--text-secondary, #667085); font-size: .85rem; }
    .cov-error { color: #b42318; }
    .cov-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
    .cov-card { border: 1px solid var(--border-color, #d0d5dd); border-radius: 12px; padding: 1rem; font-size: .85rem; }
    .cov-card p { margin: .3rem 0; overflow-wrap: anywhere; }
    .cov-card-head { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
    .cov-pill { font-size: .72rem; padding: .15rem .5rem; border-radius: 999px; background: #f2f4f7; color: #475467; }
    .cov-pill.ok { background: #dcfae6; color: #067647; }
    .cov-gap { color: #93370d; }
  `],
})
export class DataCoverageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly state = signal<'loading' | 'error' | 'loaded'>('loading');
  readonly data = signal<CoverageResponse | null>(null);

  visible = (ps: any[]) => (ps ?? []).filter((p) => ['meta','google','tiktok','snapchat','x'].includes(p.provider));
  label = (p: any) => PROVIDER_LABEL[p as keyof typeof PROVIDER_LABEL] || String(p);
  status = (s: any) => STATUS_LABEL[s as keyof typeof STATUS_LABEL];
  totals = (p: any) => formatRecordedTotals(p);
  sync = syncLine;
  allEmpty = () => this.visible(this.data()?.platforms ?? []).every((p) => p.status === 'not_connected');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.state.set('loading');
    this.http.get<{ success: boolean; data: CoverageResponse }>('/api/v1/analytics/data-coverage').subscribe({
      next: (res) => {
        if (res?.success && res.data?.platforms) { this.data.set(res.data); this.state.set('loaded'); }
        else { this.data.set(null); this.state.set('error'); }
      },
      error: () => { this.data.set(null); this.state.set('error'); },
    });
  }
}
