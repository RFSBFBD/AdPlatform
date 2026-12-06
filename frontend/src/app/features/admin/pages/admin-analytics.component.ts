import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, Overview, SiteAnalytics } from '../admin.service';
import { ADMIN_UI } from '../admin-ui';
import { I18nService } from '../../../core/i18n/i18n.service';

/**
 * Analytics page: only real numbers. Everything here comes from /platform/site-analytics
 * (landing page traffic, funnel, scroll depth, clicks) or /platform/overview (the platform
 * itself). When tracking is off or a counter is empty the page says so instead of filling in.
 */
@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <div class="stack">
      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.an_site' | t }}</h3>
          <div class="side">
            <span class="pill" [class.ok]="site()?.tracking_enabled" [class.off]="site() && !site()!.tracking_enabled">
              {{ (site()?.tracking_enabled ? 'adm.an_tracking_on' : 'adm.an_tracking_off') | t }}
            </span>
            <div class="chiprow">
              @for (d of [7, 30, 90]; track d) {
                <button type="button" class="chip" [class.on]="days() === d" (click)="setDays(d)">
                  {{ 'adm.an_days' | t: { n: d } }}
                </button>
              }
            </div>
          </div>
        </div>

        @if (error()) { <div class="err">{{ error() }}</div> }

        @if (site(); as st) {
          @if (!st.tracking_enabled) {
            <p class="hint warn-hint">{{ 'adm.an_tracking_off_hint' | t }}</p>
          }
          <div class="kpi-grid">
            <article class="kpi">
              <span class="l">{{ 'adm.visitors' | t }}</span>
              <strong class="v num">{{ st.visitors | number }}</strong>
              <span class="h">{{ 'adm.an_window' | t: { n: st.days } }}</span>
            </article>
            <article class="kpi">
              <span class="l">{{ 'adm.page_views' | t }}</span>
              <strong class="v num">{{ st.page_views | number }}</strong>
              <span class="h">{{ 'adm.an_per_visitor' | t: { n: viewsPerVisitor(st) } }}</span>
            </article>
            <article class="kpi">
              <span class="l">{{ 'adm.signups' | t }}</span>
              <strong class="v num">{{ signups(st) | number }}</strong>
              <span class="h">{{ 'adm.an_of_visitors' | t: { n: pct(signups(st), st.visitors) } }}</span>
            </article>
            <article class="kpi" [class.alert]="!st.tracking_enabled">
              <span class="l">{{ 'adm.an_retention' | t }}</span>
              <strong class="v num">{{ st.retention_days | number }}</strong>
              <span class="h">{{ 'adm.an_retention_h' | t }}</span>
            </article>
          </div>

          <div class="grid2">
            <article class="card inner">
              <div class="card-h"><h3>{{ 'adm.an_funnel' | t }}</h3></div>
              @if (!st.visitors) {
                <div class="empty">{{ 'adm.an_no_visitors' | t }}</div>
              } @else if (st.funnel?.length) {
                <div class="bars">
                  @for (f of st.funnel; track f.step; let i = $index) {
                    <div class="bar-row">
                      <span class="bl">{{ stepLabel(f.step) | t }}</span>
                      <span class="track"><i class="fill" [style.width.%]="pct(f.visitors, st.visitors)"></i></span>
                      <span class="bv">{{ f.visitors | number }} · {{ pct(f.visitors, st.visitors) }}%</span>
                    </div>
                    @if (i < st.funnel.length - 1 && f.visitors > 0 && f.visitors - st.funnel[i + 1].visitors > 0) {
                      <div class="drop">{{ 'adm.an_drop' | t: { n: pct(f.visitors - st.funnel[i + 1].visitors, f.visitors) } }}</div>
                    }
                  }
                </div>
              } @else {
                <div class="empty">{{ 'adm.no_data' | t }}</div>
              }
            </article>

            <article class="card inner">
              <div class="card-h"><h3>{{ 'adm.an_scroll' | t }}</h3></div>
              @if (!st.visitors) {
                <div class="empty">{{ 'adm.an_no_visitors' | t }}</div>
              } @else if (scrollRows(st).length) {
                <div class="bars">
                  @for (s of scrollRows(st); track s.depth) {
                    <div class="bar-row">
                      <span class="bl">{{ s.depth }}%</span>
                      <span class="track"><i class="fill gold" [style.width.%]="pct(s.count, st.visitors)"></i></span>
                      <span class="bv">{{ s.count | number }} · {{ pct(s.count, st.visitors) }}%</span>
                    </div>
                  }
                </div>
              } @else {
                <div class="empty">{{ 'adm.no_data' | t }}</div>
              }
              <p class="hint">{{ 'adm.an_scroll_hint' | t }}</p>
            </article>
          </div>

          <article class="card inner">
            <div class="card-h"><h3>{{ 'adm.an_clicks' | t }}</h3></div>
            @if (clickRows(st).length) {
              <table class="t">
                <thead>
                  <tr>
                    <th>{{ 'adm.an_target' | t }}</th>
                    <th>{{ 'adm.an_clicks_n' | t }}</th>
                    <th>{{ 'adm.an_visitors_n' | t }}</th>
                    <th>{{ 'adm.an_rate' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of clickRows(st); track c.key) {
                    <tr>
                      <td>{{ targetLabel(c.key) | t }}</td>
                      <td class="num">{{ c.clicks | number }}</td>
                      <td class="num">{{ c.visitors | number }}</td>
                      <td class="num">{{ pct(c.clicks, st.page_views) }}%</td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              <div class="empty">{{ 'adm.no_data' | t }}</div>
            }
            <p class="hint" [title]="st.note">{{ 'adm.an_note' | t }}</p>
          </article>
        } @else if (!error()) {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        }
      </section>

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.an_platform' | t }}</h3>
          <span class="small muted">{{ 'adm.an_platform_h' | t }}</span>
        </div>
        @if (overview(); as o) {
          <div class="kpi-grid">
            <article class="kpi">
              <span class="l">{{ 'adm.k_agencies' | t }}</span>
              <strong class="v num">{{ o.agencies | number }}</strong>
              <span class="h">{{ 'adm.k_agencies_h' | t: { n: o.suspended } }}</span>
            </article>
            <article class="kpi good">
              <span class="l">{{ 'adm.k_active' | t }}</span>
              <strong class="v num">{{ (o.by_subscription_status['active'] || 0) | number }}</strong>
              <span class="h">{{ 'adm.k_active_h' | t }}</span>
            </article>
            <article class="kpi">
              <span class="l">{{ 'adm.k_trial' | t }}</span>
              <strong class="v num">{{ (o.by_subscription_status['trial'] || 0) | number }}</strong>
              <span class="h">{{ 'adm.k_trial_h' | t }}</span>
            </article>
            <article class="kpi">
              <span class="l">{{ 'adm.k_accounts' | t }}</span>
              <strong class="v num">{{ o.connected_ad_accounts | number }}</strong>
              <span class="h">{{ 'adm.k_accounts_h' | t }}</span>
            </article>
          </div>

          <div class="grid2">
            <div>
              <h4 class="sub-h">{{ 'adm.plan_mix' | t }}</h4>
              @if (planRows().length) {
                <div class="bars">
                  @for (p of planRows(); track p.key) {
                    <div class="bar-row">
                      <span class="bl">{{ p.label }}</span>
                      <span class="track"><i class="fill" [style.width.%]="pct(p.count, o.agencies)"></i></span>
                      <span class="bv">{{ p.count | number }}</span>
                    </div>
                  }
                </div>
              } @else {
                <div class="empty">{{ 'adm.no_data' | t }}</div>
              }
            </div>
            <div>
              <h4 class="sub-h">{{ 'adm.status_mix' | t }}</h4>
              @if (statusRows().length) {
                <div class="bars">
                  @for (s of statusRows(); track s.key) {
                    <div class="bar-row">
                      <span class="bl">{{ statusLabel(s.key) | t }}</span>
                      <span class="track"><i class="fill gold" [style.width.%]="pct(s.count, o.agencies)"></i></span>
                      <span class="bv">{{ s.count | number }}</span>
                    </div>
                  }
                </div>
              } @else {
                <div class="empty">{{ 'adm.no_data' | t }}</div>
              }
            </div>
          </div>
        } @else {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .card.inner { box-shadow: none; background: #fffdfb; }
    .sub-h { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: #4a3a42; }
    .drop { font-size: 11px; color: #b42318; margin: -6px 0 2px; padding-inline-start: 2px; }
    .warn-hint { color: #96601a; }
  `],
})
export class AdminAnalyticsPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly overview = input<Overview | null>(null);
  readonly site = signal<SiteAnalytics | null>(null);
  readonly days = signal(30);
  readonly error = signal('');

  readonly planRows = computed(() => {
    const o = this.overview();
    if (!o) return [];
    return Object.entries(o.by_plan ?? {})
      .map(([key, count]) => ({ key, label: this.planLabel(key), count }))
      .sort((a, b) => b.count - a.count);
  });

  readonly statusRows = computed(() => {
    const o = this.overview();
    if (!o) return [];
    return Object.entries(o.by_subscription_status ?? {})
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count);
  });

  ngOnInit(): void {
    this.load();
  }

  setDays(d: number): void {
    this.days.set(d);
    this.load();
  }

  load(): void {
    this.error.set('');
    this.api.siteAnalytics(this.days()).subscribe({
      next: (s) => this.site.set(s),
      error: () => this.error.set(this.i18n.t('adm.err_analytics')),
    });
  }

  viewsPerVisitor(st: SiteAnalytics): string {
    if (!st.visitors) return '0';
    return (st.page_views / st.visitors).toFixed(1);
  }

  signups(st: SiteAnalytics): number {
    return (st.funnel ?? []).find((f) => /sign/i.test(f.step))?.visitors ?? 0;
  }

  scrollRows(st: SiteAnalytics): { depth: string; count: number }[] {
    return Object.entries(st.scroll_reach ?? {})
      .map(([depth, count]) => ({ depth, count }))
      .sort((a, b) => Number(a.depth) - Number(b.depth));
  }

  clickRows(st: SiteAnalytics): { key: string; clicks: number; visitors: number }[] {
    return Object.entries(st.clicks ?? {})
      .map(([key, v]) => ({ key, clicks: v.clicks, visitors: v.visitors }))
      .sort((a, b) => b.clicks - a.clicks);
  }

  pct(n: number, total: number): number {
    return total > 0 ? Math.round((n / total) * 100) : 0;
  }

  statusLabel(key: string): string {
    const map: Record<string, string> = {
      none: 'adm.st_none',
      trial: 'adm.st_trial',
      active: 'adm.st_active',
      pending: 'adm.st_pending',
      past_due: 'adm.st_past_due',
      canceled: 'adm.st_canceled',
      expired: 'adm.st_expired',
    };
    return map[key] ?? key;
  }

  planLabel(key: string): string {
    const row = this.overview()?.plans?.[key];
    return row?.label_ar || row?.label_en || row?.label || key;
  }

  stepLabel(step: string): string {
    const map: Record<string, string> = {
      'Visited the page': 'adm.step_visited',
      'Scrolled to 50%': 'adm.step_scroll50',
      'Scrolled to the end': 'adm.step_scroll100',
      'Clicked Sign in': 'adm.step_signin',
      'Clicked Request demo': 'adm.step_demo',
      'Signed up': 'adm.step_signup',
    };
    return map[step] ?? step;
  }

  targetLabel(target: string): string {
    const map: Record<string, string> = {
      signin_nav: 'adm.tgt_signin_nav',
      signin_hero: 'adm.tgt_signin_hero',
      signin_final: 'adm.tgt_signin_final',
      demo_hero: 'adm.tgt_demo_hero',
      demo_final: 'adm.tgt_demo_final',
    };
    return map[target] ?? target;
  }
}
