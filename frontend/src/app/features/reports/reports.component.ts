import { Component, effect, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';

interface Totals { spend: number | null; impressions: number | null; clicks: number | null; conversions: number | null; conversion_value: number | null; }
interface Platform { provider: string; status: string; days_with_data: number; first_date: string | null; last_date: string | null; totals_by_currency: Record<string, Totals>; totals_status: string; gaps: string[]; }
interface Budget { monthly_cap: number; currency: string; warn_percent: number; month_to_date: { spend: number; other_currencies: string[] }; alerts: { kind: string; at: string }[]; }
interface Report { client: { name: string }; scope?: string; connected_accounts?: number; start_date: string; end_date: string; days: number; platforms: Platform[]; note: string; budget: Budget | null; }

/** Arabic report for one client plus budget status and alerts. Everything shown is a recorded figure; a missing number is "غير متاح", never zero. */
@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TPipe],
  template: `
    <section class="rep">
      <h2 data-test="page-title">{{ (portfolio() ? 'rep.portfolio_title' : 'rep.title') | t }}</h2>
      <div class="bar no-print">
        @if (workspace.clients().length) {
          <select name="client" [ngModel]="clientId()" (ngModelChange)="pick($event)">
            <option [ngValue]="null">{{ 'rep.empty_pick' | t }}</option>
            @for (c of workspace.clients(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
          </select>
        }
        @for (n of [7, 30, 90]; track n) { <button type="button" [class.on]="days() === n" (click)="setDays(n)">{{ 'rep.last_days' | t:{p0: n} }}</button> }
        <button type="button" (click)="print()" [disabled]="!canPrint()">{{ 'rep.print' | t }}</button>
        @if (!canPrint()) { <span class="muted small" data-test="print-hint">{{ 'rep.print_needs_data' | t }}</span> }
      </div>

      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      @if (portfolioEmpty()) {
        <p class="muted" data-test="rep-empty">
          {{ 'rep.no_accounts_yet' | t }}
          <a routerLink="/accounts">{{ 'rep.connect_an_account' | t }}</a>
        </p>
      } @else if (report(); as r) {
        @if (r.scope === 'portfolio') {
          <p class="muted" data-test="portfolio-note">{{ 'rep.portfolio_scope_note' | t }}</p>
        } @else {
          <h3 data-test="title">{{ 'rep.client_ads_report' | t:{p0: r.client.name} }}</h3>
        }
        <p class="muted"><bdi dir="ltr">{{ r.start_date }}</bdi> {{ 'rep.to' | t }} <bdi dir="ltr">{{ r.end_date }}</bdi></p>

        @if (r.scope !== 'portfolio') {
        <section class="box" data-test="budget">
          <h4>{{ 'rep.month_budget' | t }}</h4>
          @if (r.budget; as b) {
            <p>{{ 'rep.spent_this_month' | t }} <strong><bdi dir="ltr">{{ fmt(b.month_to_date.spend) }} {{ b.currency }}</bdi></strong> {{ 'rep.of_cap' | t }} <bdi dir="ltr">{{ fmt(b.monthly_cap) }} {{ b.currency }}</bdi> ({{ pct(b) }}%).</p>
            <div class="meter" [class.warn]="pct(b) >= b.warn_percent" [class.over]="pct(b) >= 100"><span [style.width.%]="min100(pct(b))"></span></div>
            @if (b.month_to_date.other_currencies.length) { <p class="gap">{{ 'rep.other_currencies' | t:{p0: b.month_to_date.other_currencies.join(", ")} }}</p> }
            @for (a of b.alerts; track a.kind) { <p class="alert">{{ a.kind === 'cap' ? ('rep.cap_reached' | t) : ('rep.warn_exceeded' | t:{p0: b.warn_percent}) }}</p> }
          } @else { <p class="muted">{{ 'rep.no_cap' | t }}</p> }
          @if (canManage) {
            <form class="rule no-print" (ngSubmit)="saveRule()">
              <input name="cap" type="number" min="1" [(ngModel)]="cap" [placeholder]="'rep.monthly_cap_ph' | t" />
              <input name="cur" [(ngModel)]="cur" maxlength="3" [placeholder]="'rep.currency_ph' | t" />
              <input name="warn" type="number" min="1" max="99" [(ngModel)]="warn" [placeholder]="'rep.warn_ph' | t" />
              <button type="submit" [disabled]="busy() || !cap || cur.length !== 3">{{ 'rep.save_cap' | t }}</button>
              @if (r.budget) { <button type="button" (click)="removeRule()" [disabled]="busy()">{{ 'rep.remove_cap' | t }}</button> }
            </form>
          }
        </section>

        <section class="box no-print" data-test="schedule">
          <h4>{{ 'rep.scheduled' | t }}</h4>
          @if (schedule(); as sc) { <p>{{ 'rep.schedule_desc' | t:{p0: (sc.frequency === 'monthly' ? ('rep.every_month' | t) : ('rep.every_week' | t)), p1: sc.days} }} <bdi dir="ltr">{{ sc.next_run_at.slice(0, 10) }}</bdi></p> }
          @else { <p class="muted">{{ 'rep.no_schedule' | t }}</p> }
          @if (canManage) {
            <form class="rule" (ngSubmit)="saveSchedule()">
              <select name="freq" [(ngModel)]="freq"><option value="weekly">{{ 'rep.weekly' | t }}</option><option value="monthly">{{ 'rep.monthly' | t }}</option></select>
              <select name="sdays" [(ngModel)]="sdays"><option [ngValue]="7">{{ 'rep.last_7' | t }}</option><option [ngValue]="30">{{ 'rep.last_30' | t }}</option><option [ngValue]="90">{{ 'rep.last_90' | t }}</option></select>
              <button type="submit" [disabled]="busy()">{{ 'rep.save_schedule' | t }}</button>
              @if (schedule()) { <button type="button" (click)="removeSchedule()" [disabled]="busy()">{{ 'rep.remove_schedule' | t }}</button> }
            </form>
          }
        </section>

        }
        @for (p of r.platforms; track p.provider) {
          <section class="box">
            <h4>{{ label(p.provider) }}</h4>
            @if (p.status === 'connected_no_data') { <p>{{ 'rep.connected_no_data' | t }}</p> }
            @else if (p.totals_status !== 'available') { <p>{{ 'rep.totals_withheld' | t }}</p> }
            @else {
              @for (cur of currencies(p); track cur) {
                <table>
                  <caption>{{ 'rep.totals_in_currency' | t:{p0: cur, p1: p.days_with_data} }}</caption>
                  <tbody>
                    <tr><th>{{ 'rep.spend' | t }}</th><td>{{ show(p.totals_by_currency[cur].spend) }}</td></tr>
                    <tr><th>{{ 'rep.impressions' | t }}</th><td>{{ show(p.totals_by_currency[cur].impressions) }}</td></tr>
                    <tr><th>{{ 'rep.clicks' | t }}</th><td>{{ show(p.totals_by_currency[cur].clicks) }}</td></tr>
                    <tr><th>{{ 'rep.conversions' | t }}</th><td>{{ show(p.totals_by_currency[cur].conversions) }}</td></tr>
                    <tr><th>{{ 'rep.conversion_value' | t }}</th><td>{{ show(p.totals_by_currency[cur].conversion_value) }}</td></tr>
                  </tbody>
                </table>
              }
            }
          </section>
        } @empty { <p class="muted">{{ 'rep.no_platforms' | t }}</p> }
        <p class="muted small">{{ 'rep.note' | t }}</p>

        <div class="share no-print">
          <button type="button" (click)="copy()" data-test="copy">{{ 'rep.copy_summary' | t }}</button>
          <a [href]="waLink()" target="_blank" rel="noopener" data-test="wa">{{ 'rep.open_whatsapp' | t }}</a>
          @if (copied()) { <span class="muted">{{ 'rep.copied' | t }}</span> }
        </div>
      } @else if (!error()) {
        @if (workspace.clients().length === 0) {
          <p class="muted" data-test="rep-empty">
            {{ 'rep.no_accounts_yet' | t }}
            <a routerLink="/accounts">{{ 'rep.connect_an_account' | t }}</a>
          </p>
        } @else {
          <p class="muted" data-test="rep-empty">{{ 'rep.empty_pick' | t }}</p>
        }
      }
    </section>
  `,
  styles: [`
    .rep { max-width: 820px; display: grid; gap: 10px; line-height: 1.8; }
    .bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .bar select { min-width: 200px; }
    .bar button { background: var(--bg-surface, #fff); border: 1px solid var(--border-strong, #cbd5e1); color: var(--text-main, #0f172a); padding: .5rem .9rem; border-radius: var(--radius-md, 12px); font-weight: 700; font-size: .9375rem; white-space: nowrap; }
    .bar button:hover:not(:disabled) { border-color: var(--primary, #4a0e27); color: var(--primary, #4a0e27); }
    .bar button.on { background: var(--primary, #4a0e27); border-color: var(--primary, #4a0e27); color: #fff; }
    .bar button:disabled { opacity: .5; cursor: not-allowed; }
    .rule button, .share button { background: var(--primary, #4a0e27); border: 1px solid var(--primary, #4a0e27); color: #fff; padding: .5rem .9rem; border-radius: var(--radius-md, 12px); font-weight: 700; }
    .rule button:disabled { opacity: .5; cursor: not-allowed; }
    .box { border: 1px solid var(--border-subtle, #e2e8f0); border-radius: var(--radius-md, 12px); padding: 14px; }
    h2, h3, h4 { margin: 4px 0; }
    .muted a { color: var(--primary, #4a0e27); font-weight: 700; text-decoration: underline; }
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
  private readonly i18n = inject(I18nService);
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
  /** The owner without any client still gets a report: every connected account, no client needed. */
  readonly portfolio = signal(false);
  /** A workspace report with nothing connected yet: the next step is connecting an account. */
  /** Nothing to print until a report with figures is on screen. */
  readonly canPrint = computed(() => !!this.report() && !this.portfolioEmpty());
  readonly portfolioEmpty = computed(() => {
    const r = this.report();
    return r?.scope === 'portfolio' && (r.connected_accounts ?? 0) === 0;
  });
  private portfolioRequested = false;

  constructor() {
    effect(() => {
      const ready = this.workspace.ready();
      const hasClients = this.workspace.clients().length > 0;
      if (!ready || hasClients || this.clientId() !== null || this.portfolioRequested) { return; }
      this.portfolioRequested = true;
      this.portfolio.set(true);
      this.loadPortfolio();
    });
  }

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
    this.http.put(`/api/v1/clients/${this.clientId()}/report-schedule`, { frequency: this.freq, days: this.sdays }).subscribe({ next: () => { this.busy.set(false); this.loadSchedule(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || this.i18n.t('rep.schedule_save_failed')); } });
  }
  removeSchedule(): void {
    this.busy.set(true);
    this.http.delete(`/api/v1/clients/${this.clientId()}/report-schedule`).subscribe({ next: () => { this.busy.set(false); this.loadSchedule(); }, error: () => this.busy.set(false) });
  }

  label(p: string): string { const k = 'rep.provider_' + p; const v = this.i18n.t(k); return v === k ? p : v; }
  currencies(p: Platform): string[] { return Object.keys(p.totals_by_currency).sort(); }
  show(v: number | null): string { return v === null || v === undefined ? this.i18n.t('rep.na') : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  fmt(v: number): string { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  pct(b: Budget): number { return b.monthly_cap > 0 ? Math.round((b.month_to_date.spend / b.monthly_cap) * 100) : 0; }
  min100(n: number): number { return Math.min(100, n); }
  print(): void { window.print(); }

  pick(id: number | null): void { this.clientId.set(id); this.portfolio.set(false); this.load(); this.loadSchedule(); }
  setDays(n: number): void { this.days.set(n); if (this.portfolio()) { this.loadPortfolio(); } else { this.load(); } }

  /** Report over every connected account of the workspace, for owners who have no client records. */
  loadPortfolio(): void {
    this.error.set('');
    this.http.get<{ data: Report }>(`/api/v1/reports/portfolio?days=${this.days()}`).subscribe({
      next: (res) => {
        // An unexpected body must not render as a half-empty report.
        if (!res?.data || !Array.isArray(res.data.platforms)) { this.error.set(this.i18n.t('rep.load_failed')); return; }
        this.report.set(res.data);
      },
      error: () => this.error.set(this.i18n.t('rep.load_failed')),
    });
  }

  load(): void {
    const id = this.clientId();
    this.error.set('');
    if (id === null) { if (!this.portfolio()) { this.report.set(null); } return; }
    this.http.get<{ data: Report }>(`/api/v1/clients/${id}/report?days=${this.days()}`).subscribe({
      next: (res) => {
        this.report.set(res.data);
        this.cap = res.data.budget?.monthly_cap ?? null; this.cur = res.data.budget?.currency ?? 'EGP'; this.warn = res.data.budget?.warn_percent ?? 80;
      },
      error: () => this.error.set(this.i18n.t('rep.load_failed')),
    });
  }

  private done = { next: () => { this.busy.set(false); this.load(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || this.i18n.t('rep.save_failed')); } };

  saveRule(): void {
    this.busy.set(true);
    this.http.put(`/api/v1/clients/${this.clientId()}/alert-rule`, { monthly_cap: this.cap, currency: this.cur.toUpperCase(), warn_percent: this.warn || 80 }).subscribe(this.done);
  }
  removeRule(): void { this.busy.set(true); this.http.delete(`/api/v1/clients/${this.clientId()}/alert-rule`).subscribe(this.done); }

  private buildSummary(): string {
    this.i18n.lang();
    const r = this.report();
    if (!r) { return ''; }
    const heading = r.scope === 'portfolio' ? this.i18n.t('rep.portfolio_title') : this.i18n.t('rep.summary_title', { p0: r.client.name, p1: r.start_date, p2: r.end_date });
    const lines = [r.scope === 'portfolio' ? heading + ` (${r.start_date} - ${r.end_date})` : heading];
    for (const p of r.platforms) {
      if (p.totals_status !== 'available') { lines.push(this.i18n.t('rep.summary_no_numbers', { p0: this.label(p.provider) })); continue; }
      for (const c of this.currencies(p)) { const t = p.totals_by_currency[c]; lines.push(this.i18n.t('rep.summary_line', { p0: this.label(p.provider), p1: c, p2: this.show(t.spend), p3: this.show(t.clicks), p4: this.show(t.conversions) })); }
    }
    if (r.budget) { lines.push(this.i18n.t('rep.summary_budget', { p0: this.fmt(r.budget.month_to_date.spend), p1: this.fmt(r.budget.monthly_cap), p2: r.budget.currency, p3: this.pct(r.budget) })); }
    return lines.join('\n');
  }

  waLink(): string { return 'https://wa.me/?text=' + encodeURIComponent(this.summary()); }
  copy(): void {
    navigator.clipboard?.writeText(this.summary()).then(() => { this.copied.set(true); setTimeout(() => this.copied.set(false), 2500); }, () => this.error.set(this.i18n.t('rep.copy_failed')));
  }
}
