import { Component, Input, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { BillingService } from '../../../core/services/billing.service';

/** What the plan includes and how much is used. `section` picks the credits panel (with history) or the workspace and platform limits. */
@Component({
  selector: 'app-plan-usage',
  standalone: true,
  imports: [CommonModule, DatePipe],
  template: `
    @if (b.usage(); as u) {
      <section class="pu" [attr.data-section]="section">
        <header>
          <strong>باقة {{ u.label }}</strong>
          <span class="sub">{{ u.billing_interval === 'yearly' ? 'فوترة سنوية' : 'فوترة شهرية' }}@if (u.price_egp !== null) { · {{ u.price_egp | number }} EGP{{ u.billing_interval === 'yearly' ? ' في السنة' : ' في الشهر' }} }</span>
        </header>
        @if (section === 'credits') {
          <div class="meter" data-test="credits">
            @if (u.ai_credits.unlimited) {
              <p>رصيد الذكاء الاصطناعي: غير محدود (مالك المنصة).</p>
            } @else {
              <p><b>{{ u.ai_credits.balance }}</b> من {{ (u.ai_credits.allowance ?? 0) + u.ai_credits.adjustments }} رصيد ذكاء اصطناعي متبقٍ هذا الشهر. يتجدد في {{ u.ai_credits.resets_at | date: 'mediumDate' }}.</p>
              <div class="bar"><i [style.width.%]="pct(u.ai_credits.used, (u.ai_credits.allowance ?? 0) + u.ai_credits.adjustments)"></i></div>
              @if ((u.ai_credits.balance ?? 0) <= 0) { <p class="err" role="alert">انتهى رصيد هذا الشهر. ميزات الذكاء الاصطناعي متوقفة حتى التجديد. الاقتراحات تستمر بترتيبها الثابت.</p> }
            }
            <p class="hint">كل استدعاء للذكاء الاصطناعي يكلف رصيداً واحداً ويُخصم قبل الاستدعاء. الاستدعاء الذي يفشل يُردّ رصيده.</p>
          </div>
          <table class="hist">
            <thead><tr><th>الوقت</th><th>العملية</th><th>الرصيد</th></tr></thead>
            <tbody>
              @for (e of b.history(); track e.id) {
                <tr><td>{{ e.created_at | date: 'short' }}</td><td>{{ e.kind }}{{ e.action ? ' · ' + e.action : '' }}{{ e.note ? ' · ' + e.note : '' }}</td><td [class.neg]="e.delta < 0">{{ e.delta > 0 ? '+' : '' }}{{ e.delta }}</td></tr>
              } @empty { <tr><td colspan="3">لا توجد استدعاءات ذكاء اصطناعي في هذا الحساب بعد.</td></tr> }
            </tbody>
          </table>
        } @else {
          <ul class="limits" data-test="limits">
            <li><span>مساحات العملاء</span><b>{{ u.workspaces.used }} / {{ u.workspaces.limit ?? 'غير محدود' }}</b>@if (u.workspaces.limit !== null && u.workspaces.used >= u.workspaces.limit) { <em class="err">وصلت للحد: المساحة الإضافية {{ u.extra_workspace_price_egp }} EGP في الشهر</em> }</li>
            <li><span>المنصات الإعلانية</span><b>{{ u.platforms.used }} / {{ u.platforms.limit ?? 'غير محدود' }}</b></li>
            <li><span>مقاعد الفريق</span><b>{{ u.seats.used ?? 1 }} / {{ u.seats.limit ?? 'غير محدود' }}</b><em>أنت وأعضاء الفريق والدعوات المفتوحة</em></li>
          </ul>
        }
      </section>
    }
  `,
  styles: [`
    .pu { border: 1px solid var(--border, #e4e7ec); border-radius: 10px; padding: 14px; display: grid; gap: 10px; background: #fff; }
    header { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .sub, .hint, em { opacity: .7; font-size: 13px; font-style: normal; }
    .bar { height: 8px; border-radius: 99px; background: #eef0f4; overflow: hidden; }
    .bar i { display: block; height: 100%; background: var(--primary, #0b6b5c); }
    .err { color: #b42318; opacity: 1; }
    .limits { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .limits li { display: flex; gap: 10px; flex-wrap: wrap; align-items: baseline; }
    .limits li span { min-width: 150px; }
    .hist { width: 100%; font-size: 13px; border-collapse: collapse; }
    .hist th, .hist td { text-align: start; padding: 4px 6px; border-bottom: 1px solid #eef0f4; }
    .neg { color: #b42318; }
  `],
})
export class PlanUsageComponent implements OnInit {
  readonly b = inject(BillingService);
  @Input() section: 'credits' | 'limits' = 'limits';
  ngOnInit(): void {
    this.b.refresh();
    if (this.section === 'credits') this.b.loadHistory();
  }
  pct(used: number, total: number): number { return total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 100; }
}
