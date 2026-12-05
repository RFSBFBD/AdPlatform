import { TPipe } from '../../../core/i18n/t.pipe';
import { Component, Input, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { BillingService } from '../../../core/services/billing.service';

/** What the plan includes and how much is used. `section` picks the credits panel (with history) or the workspace and platform limits. */
@Component({
  selector: 'app-plan-usage',
  standalone: true,
  imports: [TPipe, CommonModule, DatePipe],
  template: `
    @if (b.usage(); as u) {
      <section class="pu" [attr.data-section]="section">
        <header>
          <strong>{{ 'shared.plan' | t:{p0: (u.label)} }}</strong>
          <span class="sub">{{ u.billing_interval === 'yearly' ? ('shared.billed_yearly' | t) : ('shared.billed_monthly' | t) }}@if (u.price_egp !== null) { {{ 'shared.egp' | t:{p0: (u.price_egp | number), p1: (u.billing_interval === 'yearly' ? ('shared.per_year' | t) : ('shared.per_month' | t))} }} }</span>
        </header>
        @if (section === 'credits') {
          <div class="meter" data-test="credits">
            @if (u.ai_credits.unlimited) {
              <p>{{ 'shared.ai_credits_unlimited_platform_owner' | t }}</p>
            } @else {
              <p><b>{{ u.ai_credits.balance }}</b> {{ 'shared.of_ai_credits_left_this' | t:{p0: ((u.ai_credits.allowance ?? 0) + u.ai_credits.adjustments), p1: (u.ai_credits.resets_at | date: 'mediumDate')} }}</p>
              <div class="bar"><i [style.width.%]="pct(u.ai_credits.used, (u.ai_credits.allowance ?? 0) + u.ai_credits.adjustments)"></i></div>
              @if ((u.ai_credits.balance ?? 0) <= 0) { <p class="err" role="alert">{{ 'shared.monthly_credits_are_used_up' | t }}</p> }
            }
            <p class="hint">{{ 'shared.each_ai_call_costs_1' | t }}</p>
          </div>
          <table class="hist">
            <thead><tr><th>{{ 'shared.when' | t }}</th><th>{{ 'shared.what' | t }}</th><th>{{ 'shared.credits' | t }}</th></tr></thead>
            <tbody>
              @for (e of b.history(); track e.id) {
                <tr><td>{{ e.created_at | date: 'short' }}</td><td>{{ e.kind }}{{ e.action ? ' · ' + e.action : '' }}{{ e.note ? ' · ' + e.note : '' }}</td><td [class.neg]="e.delta < 0">{{ e.delta > 0 ? '+' : '' }}{{ e.delta }}</td></tr>
              } @empty { <tr><td colspan="3">{{ 'shared.no_ai_calls_yet_this' | t }}</td></tr> }
            </tbody>
          </table>
        } @else {
          <ul class="limits" data-test="limits">
            <li><span>{{ 'shared.client_workspaces' | t }}</span><b>{{ u.workspaces.used }} / {{ u.workspaces.limit ?? ('shared.unlimited' | t) }}</b>@if (u.workspaces.limit !== null && u.workspaces.used >= u.workspaces.limit) { <em class="err">{{ 'shared.limit_reached_extra_workspace_egp' | t:{p0: (u.extra_workspace_price_egp)} }}</em> }</li>
            <li><span>{{ 'shared.ad_platforms' | t }}</span><b>{{ u.platforms.used }} / {{ u.platforms.limit ?? ('shared.unlimited' | t) }}</b></li>
            <li><span>{{ 'shared.team_seats' | t }}</span><b>{{ u.seats.used ?? 1 }} / {{ u.seats.limit ?? ('shared.unlimited' | t) }}</b><em>{{ 'shared.you_team_members_and_open' | t }}</em></li>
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
    .limits li b { direction: ltr; unicode-bidi: isolate; }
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
