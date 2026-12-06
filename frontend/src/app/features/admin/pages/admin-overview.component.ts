import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, Agency, Overview, SiteAnalytics } from '../admin.service';
import { AdminView } from '../admin-view';
import { ADMIN_UI } from '../admin-ui';
import { I18nService } from '../../../core/i18n/i18n.service';

/** First screen: the numbers that matter, what needs a decision, and where page visitors stop. */
@Component({
  selector: 'app-admin-overview',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <div class="stack">
      @if (error()) { <div class="err">{{ error() }}</div> }

      @if (loading() && !overview()) {
        <div class="loading">{{ 'adm.loading' | t }}</div>
      }

      @if (overview(); as o) {
        <section class="kpi-grid">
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
          <article class="kpi" [class.alert]="(o.by_subscription_status['pending'] || 0) > 0">
            <span class="l">{{ 'adm.k_pending' | t }}</span>
            <strong class="v num">{{ (o.by_subscription_status['pending'] || 0) | number }}</strong>
            <span class="h">{{ 'adm.k_pending_h' | t }}</span>
          </article>
          <article class="kpi">
            <span class="l">{{ 'adm.k_none' | t }}</span>
            <strong class="v num">{{ (o.by_subscription_status['none'] || 0) | number }}</strong>
            <span class="h">{{ 'adm.k_none_h' | t }}</span>
          </article>
          <article class="kpi">
            <span class="l">{{ 'adm.k_accounts' | t }}</span>
            <strong class="v num">{{ o.connected_ad_accounts | number }}</strong>
            <span class="h">{{ 'adm.k_accounts_h' | t }}</span>
          </article>
        </section>

        <section class="grid2">
          <article class="card">
            <div class="card-h">
              <h3>{{ 'adm.needs_attention' | t }}</h3>
              <span class="pill" [class.warn]="attentionCount() > 0" [class.ok]="attentionCount() === 0">
                {{ attentionCount() > 0 ? ('adm.open_items' | t: { n: attentionCount() }) : ('adm.all_clear' | t) }}
              </span>
            </div>

            <button type="button" class="att" (click)="go.emit('agencies')">
              <span class="att-t">
                <b>{{ 'adm.att_pending' | t }}</b>
                <small>{{ 'adm.att_pending_h' | t }}</small>
              </span>
              <strong class="att-n num">{{ o.by_subscription_status['pending'] || 0 }}</strong>
            </button>

            <button type="button" class="att" (click)="go.emit('trials')">
              <span class="att-t">
                <b>{{ 'adm.att_trials' | t }}</b>
                <small>{{ 'adm.att_trials_h' | t }}</small>
              </span>
              <strong class="att-n num">{{ rejectedTrials() | number }}</strong>
            </button>

            <button type="button" class="att" (click)="go.emit('inbox')">
              <span class="att-t">
                <b>{{ 'adm.att_inbox' | t }}</b>
                <small>{{ 'adm.att_inbox_h' | t }}</small>
              </span>
              <strong class="att-n num">{{ inboxNew() | number }}</strong>
            </button>
          </article>

          <article class="card">
            <div class="card-h">
              <h3>{{ 'adm.site_snapshot' | t }}</h3>
              <button type="button" class="btn sm" (click)="go.emit('analytics')">{{ 'adm.open_analytics' | t }}</button>
            </div>
            @if (site(); as st) {
              <div class="kpi-grid tight">
                <div class="mini">
                  <span class="mv num">{{ st.visitors | number }}</span>
                  <span class="ml">{{ 'adm.visitors' | t }}</span>
                </div>
                <div class="mini">
                  <span class="mv num">{{ st.page_views | number }}</span>
                  <span class="ml">{{ 'adm.page_views' | t }}</span>
                </div>
                <div class="mini">
                  <span class="mv num">{{ signups(st) | number }}</span>
                  <span class="ml">{{ 'adm.signups' | t }}</span>
                </div>
              </div>
              <div class="bars funnel">
                @for (f of topFunnel(st); track f.step) {
                  <div class="bar-row">
                    <span class="bl">{{ stepLabel(f.step) | t }}</span>
                    <span class="track"><i class="fill" [style.width.%]="pct(f.visitors, st.visitors)"></i></span>
                    <span class="bv">{{ f.visitors | number }} · {{ pct(f.visitors, st.visitors) }}%</span>
                  </div>
                }
              </div>
              @if (!st.tracking_enabled) {
                <p class="msg bad">{{ 'adm.tracking_off' | t }}</p>
              }
            } @else if (siteError()) {
              <div class="empty">{{ siteError() }}</div>
            } @else {
              <div class="loading">{{ 'adm.loading' | t }}</div>
            }
          </article>
        </section>

        <section class="grid2">
          <article class="card">
            <div class="card-h"><h3>{{ 'adm.plan_mix' | t }}</h3></div>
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
              <div class="empty">{{ 'adm.no_plans_yet' | t }}</div>
            }
          </article>

          <article class="card">
            <div class="card-h"><h3>{{ 'adm.status_mix' | t }}</h3></div>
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
            @if (!o.billing_connected) {
              <p class="hint">{{ 'adm.billing_note' | t }}</p>
            }
          </article>
        </section>

        <section class="card">
          <div class="card-h">
            <h3>{{ 'adm.latest_agencies' | t }}</h3>
            <button type="button" class="btn sm" (click)="go.emit('agencies')">{{ 'adm.open_agencies' | t }}</button>
          </div>
          @if (latest().length) {
            <table class="t">
              <thead>
                <tr>
                  <th>{{ 'adm.th_account' | t }}</th>
                  <th>{{ 'adm.th_plan' | t }}</th>
                  <th>{{ 'adm.th_status' | t }}</th>
                  <th>{{ 'adm.th_joined' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (a of latest(); track a.id) {
                  <tr>
                    <td>
                      <b>{{ a.name }}</b>
                      <div class="small muted ltr">{{ a.email }}</div>
                    </td>
                    <td>{{ planLabel(a.subscription?.plan) }}</td>
                    <td><em class="pill" [ngClass]="statusClass(a.subscription?.status)">{{ a.subscription?.status || '—' }}</em></td>
                    <td class="small muted num ltr">{{ a.created_at | date: 'd MMM y' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <div class="empty">{{ 'adm.no_agencies_yet' | t }}</div>
          }
        </section>
      }
    </div>
  `,
  styles: [ADMIN_UI, `
    .kpi-grid.tight { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
    .mini { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid #f2e6da; border-radius: 12px; background: #fdf8f2; }
    .mini .mv { font-size: 19px; font-weight: 700; }
    .mini .ml { font-size: 11.5px; color: #7a6670; }
    .funnel { margin-top: 4px; }
    .att { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; width: 100%; padding: 12px; border: 1px solid #f2e6da; border-radius: 12px; background: #fffdfb; font: inherit; text-align: start; cursor: pointer; margin-bottom: 8px; }
    .att:hover { background: #fdf6ef; }
    .att-t { display: grid; gap: 2px; }
    .att-t b { font-size: 13.5px; font-weight: 600; }
    .att-t small { font-size: 11.5px; color: #7a6670; }
    .att-n { font-size: 20px; font-weight: 700; }
    @media (max-width: 720px) { .kpi-grid.tight { grid-template-columns: 1fr; } }
  `],
})
export class AdminOverviewPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly overview = input<Overview | null>(null);
  readonly loading = input(false);
  readonly error = input('');
  readonly go = output<AdminView>();

  readonly site = signal<SiteAnalytics | null>(null);
  readonly siteError = signal('');
  readonly agencies = signal<Agency[]>([]);
  readonly rejectedTrials = signal(0);
  readonly inboxNew = signal(0);

  readonly latest = computed(() =>
    [...this.agencies()]
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
      .slice(0, 5),
  );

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

  readonly attentionCount = computed(() => {
    const o = this.overview();
    return (o?.by_subscription_status['pending'] ?? 0) + this.rejectedTrials() + this.inboxNew();
  });

  ngOnInit(): void {
    this.api.siteAnalytics(30).subscribe({
      next: (s) => this.site.set(s),
      error: () => this.siteError.set(this.i18n.t('adm.err_analytics')),
    });
    this.api.agencies().subscribe({ next: (a) => this.agencies.set(a), error: () => undefined });
    this.api.inbox().subscribe({ next: (r) => this.inboxNew.set(r.new_count), error: () => undefined });
    this.api.trialClaims().subscribe({ next: (r) => this.rejectedTrials.set(r.counts.rejected), error: () => undefined });
  }

  topFunnel(st: SiteAnalytics): { step: string; visitors: number }[] {
    return (st.funnel ?? []).slice(0, 4);
  }

  signups(st: SiteAnalytics): number {
    return (st.funnel ?? []).find((f) => /sign/i.test(f.step))?.visitors ?? 0;
  }

  pct(n: number, total: number): number {
    return total > 0 ? Math.round((n / total) * 100) : 0;
  }

  planLabel(key: string | undefined | null): string {
    const o = this.overview();
    const row = key ? o?.plans?.[key] : undefined;
    return row?.label_ar || row?.label_en || row?.label || key || '—';
  }

  statusClass(status: string | null | undefined): string {
    if (status === 'active') return 'ok';
    if (status === 'pending') return 'warn';
    if (status === 'trial') return 'info';
    return 'none';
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

  /** Funnel step names arrive from the API in English; map the known ones to dictionary keys. */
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
}
