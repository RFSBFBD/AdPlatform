import { AfterViewInit, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { gsap } from 'gsap';
import { Agency, AdminService, Overview, SiteAnalytics } from './admin.service';

/** Owner admin panel: all agencies, their plan and subscription status. Labels only, no billing. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="admin" #root>
      <div class="head">
        <div>
          <h2>Owner Admin</h2>
          <p class="sub">Every agency on the platform, its plan and subscription status. Billing is not connected: these are labels you set by hand.</p>
        </div>
      </div>

      @if (error()) { <div class="err">{{ error() }}</div> }

      @if (overview(); as o) {
        <div class="kpis">
          <div class="kpi"><span class="k">Agencies</span><strong class="n" [attr.data-n]="o.agencies">0</strong></div>
          <div class="kpi"><span class="k">Active</span><strong class="n" [attr.data-n]="o.by_subscription_status['active'] || 0">0</strong></div>
          <div class="kpi"><span class="k">On trial</span><strong class="n" [attr.data-n]="o.by_subscription_status['trial'] || 0">0</strong></div>
          <div class="kpi"><span class="k">No plan set</span><strong class="n" [attr.data-n]="o.by_subscription_status['none'] || 0">0</strong></div>
          <div class="kpi warn"><span class="k">Pending approvals</span><strong class="n" [attr.data-n]="o.by_subscription_status['pending'] || 0">0</strong></div>
          <div class="kpi"><span class="k">Ad accounts</span><strong class="n" [attr.data-n]="o.connected_ad_accounts">0</strong></div>
        </div>
      }

      @if (site(); as st) {
        <div class="panel">
          <div class="panel-h">
            <h3>Landing page, last {{ st.days }} days</h3>
            <select [ngModel]="days" (ngModelChange)="setDays($event)">
              <option [ngValue]="7">7 days</option><option [ngValue]="30">30 days</option><option [ngValue]="90">90 days</option>
            </select>
          </div>
          @if (!st.tracking_enabled) {
            <p class="err">Tracking is switched OFF (PLATFORM_TRACKING_ENABLED). The site shows no banner and collects nothing. Numbers below are from earlier data only.</p>
          } @else {
            <p class="sub">Tracking is ON. Events are deleted after {{ st.retention_days }} days.</p>
          }
          <p class="sub">{{ st.visitors }} visitors, {{ st.page_views }} page views. {{ st.note }}</p>
          <div class="funnel">
            @for (f of st.funnel; track f.step) {
              <div class="frow">
                <span class="fl">{{ f.step }}</span>
                <span class="fbar"><i class="fill" [attr.data-w]="pct(f.visitors, st.visitors)"></i></span>
                <span class="fn">{{ f.visitors }} ({{ pct(f.visitors, st.visitors) }}%)</span>
              </div>
            }
          </div>
          <div class="clicks">
            @for (c of clickList(st); track c.key) { <span class="chip">{{ c.key }}: {{ c.clicks }}</span> }
          </div>
        </div>
      }

      @if (pending().length) {
        <div class="panel pending">
          <div class="panel-h"><h3>Pending signup requests</h3></div>
          <p class="sub">New agencies asked for these plans. Contact them on WhatsApp, take payment, then activate with a plan and period. The account opens right away and stops on its own when the period ends.</p>
          @for (a of pending(); track a.id) {
            <div class="prow2">
              <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small></span>
              <span class="pw2">Plan asked: <b>{{ planLabel(a.subscription?.plan) }}</b></span>
              @if (a.subscription?.whatsapp) {
                <a class="btn whats" [href]="whatsLink(a.subscription!.whatsapp!)" target="_blank" rel="noopener">WhatsApp {{ a.subscription!.whatsapp }}</a>
              }
              <span class="act">
                <select [ngModel]="a.subscription?.plan ?? 'starter'" #pPlan>
                  @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
                </select>
                <select [ngModel]="1" #pMonths>
                  <option [ngValue]="1">1 month</option><option [ngValue]="2">2 months</option>
                  <option [ngValue]="3">3 months</option><option [ngValue]="6">6 months</option><option [ngValue]="12">12 months</option>
                </select>
                <button type="button" class="btn go" (click)="activate(a, pPlan.value, +pMonths.value)">Activate</button>
              </span>
            </div>
          }
        </div>
      }

      <div class="bar">
        <input type="search" placeholder="Search name or email" [(ngModel)]="query" (ngModelChange)="load()" />
        <select [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">All statuses</option>
          <option value="none">No plan set</option>
          @for (s of overview()?.statuses ?? []; track s) { <option [value]="s">{{ s }}</option> }
        </select>
      </div>

      <div class="table">
        <div class="row hd"><span>Agency</span><span>Plan</span><span>Payment status</span><span>Ad accounts</span><span>Period ends</span><span>Access</span><span></span></div>
        @for (a of agencies(); track a.id) {
          <div class="row item">
            <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small></span>
            <span>
              <select [ngModel]="a.subscription?.plan ?? ''" (ngModelChange)="save(a, $event, a.subscription?.status ?? 'trial')">
                <option value="" disabled>Not set</option>
                @for (p of planKeys(); track p) { <option [value]="p">{{ overview()?.plans?.[p]?.label ?? p }}</option> }
              </select>
            </span>
            <span>
              <select [ngModel]="a.subscription?.status ?? ''" (ngModelChange)="save(a, a.subscription?.plan ?? 'trial', $event)">
                <option value="" disabled>Not set</option>
                @for (s of overview()?.statuses ?? []; track s) { <option [value]="s">{{ s }}</option> }
              </select>
            </span>
            <span [class.over]="a.subscription?.over_limit">
              {{ a.ad_accounts }}@if (a.subscription && a.subscription.max_ad_accounts !== null) { / {{ a.subscription.max_ad_accounts }} }
            </span>
            <span class="period">
              <em [class]="'pill ' + periodClass(a)">{{ periodLabel(a) }}</em>
              <span class="pset">
                <select #rowMonths>
                  <option [ngValue]="1">+1 mo</option><option [ngValue]="2">+2 mo</option>
                  <option [ngValue]="3">+3 mo</option><option [ngValue]="6">+6 mo</option><option [ngValue]="12">+12 mo</option>
                </select>
                <button type="button" class="btn sm" (click)="setPeriod(a, +rowMonths.value)">Set</button>
              </span>
            </span>
            <span><em [class]="'pill ' + (a.account_status === 'active' ? 'ok' : 'off')">{{ a.account_status ?? 'active' }}</em></span>
            <span>
              <button type="button" class="btn" (click)="toggle(a)">{{ a.account_status === 'active' || !a.account_status ? 'Suspend' : 'Reactivate' }}</button>
            </span>
          </div>
        } @empty {
          <div class="empty">No agencies match.</div>
        }
      </div>
    </div>
  `,
  styles: [`
    .admin { display: grid; gap: 20px; }
    h2 { margin: 0 0 4px; }
    .sub { margin: 0; color: #667085; max-width: 70ch; }
    .err { background: #fef3f2; color: #b42318; padding: 10px 14px; border-radius: 10px; }
    .kpis { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .kpi { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 16px; display: grid; gap: 4px; }
    .k { color: #667085; font-size: 13px; }
    .kpi.warn { border-color: #fdb022; }
    .period { display: grid; gap: 4px; }
    .period .pill { justify-self: start; }
    .pill.due { background: #fffaeb; color: #b54708; }
    .pill.none { background: #f2f4f7; color: #667085; }
    .pset { display: flex; gap: 6px; align-items: center; }
    .pset select { padding: 4px 6px; font-size: 12px; }
    .btn.sm { padding: 4px 10px; font-size: 12px; }
    .n { font-size: 30px; }
    .panel { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 18px; display: grid; gap: 12px; }
    .panel-h { display: flex; justify-content: space-between; align-items: center; }
    .panel-h h3 { margin: 0; }
    .funnel { display: grid; gap: 8px; }
    .frow { display: grid; grid-template-columns: 180px 1fr 110px; gap: 12px; align-items: center; font-size: 14px; }
    .fbar { background: #f2f4f7; border-radius: 999px; height: 12px; overflow: hidden; }
    .fill { display: block; height: 100%; width: 0; background: #1d4ed8; border-radius: 999px; }
    .clicks { display: flex; gap: 8px; flex-wrap: wrap; }
    .chip { padding: 3px 10px; border: 1px solid #d0d5dd; border-radius: 999px; font-size: 13px; }
    .bar { display: flex; gap: 10px; flex-wrap: wrap; }
    input, select { padding: 8px 10px; border: 1px solid #d0d5dd; border-radius: 8px; font: inherit; background: #fff; }
    .table { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; overflow-x: auto; }
    .row { display: grid; grid-template-columns: 2fr 0.9fr 1fr 0.9fr 1.6fr 0.9fr 1fr; gap: 12px; padding: 12px 16px; align-items: center; min-width: 980px; }
    .row.hd { color: #667085; font-size: 13px; border-bottom: 1px solid #e4e7ec; }
    .row.item { border-bottom: 1px solid #f2f4f7; }
    .who { display: grid; }
    .who small { color: #667085; }
    .over { color: #b42318; font-weight: 600; }
    .pill { font-style: normal; padding: 2px 10px; border-radius: 999px; font-size: 12px; }
    .pill.ok { background: #ecfdf3; color: #067647; }
    .pill.off { background: #fef3f2; color: #b42318; }
    .btn { padding: 6px 12px; border: 1px solid #d0d5dd; background: #fff; border-radius: 8px; cursor: pointer; }
    .empty { padding: 24px; text-align: center; color: #667085; }
    .panel.pending { border-color: #fdb022; }
    .prow2 { display: grid; grid-template-columns: 2fr 1.4fr 1.6fr 2.2fr; gap: 12px; align-items: center; border-top: 1px solid #f2f4f7; padding: 12px 0; }
    .pw2 { color: #667085; font-size: 14px; } .pw2 b { color: #101828; }
    .btn.whats { border-color: #12b76a; color: #027a48; text-decoration: none; display: inline-block; font-size: 13px; }
    .act { display: flex; gap: 8px; align-items: center; justify-content: flex-end; }
    .btn.go { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
  `]
})
export class AdminComponent implements OnInit, AfterViewInit {
  private readonly api = inject(AdminService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly overview = signal<Overview | null>(null);
  readonly agencies = signal<Agency[]>([]);
  readonly pending = computed(() => this.agencies().filter((a) => a.subscription?.status === 'pending' || a.account_status === 'pending'));
  readonly site = signal<SiteAnalytics | null>(null);
  readonly error = signal('');
  days = 30;
  query = '';
  statusFilter = '';

  ngOnInit(): void {
    this.refreshOverview();
    this.load();
    this.loadSite();
  }

  ngAfterViewInit(): void {
    this.animateIn();
  }

  planKeys(): string[] {
    return Object.keys(this.overview()?.plans ?? {});
  }

  planLabel(key: string | undefined): string {
    return (key && this.overview()?.plans?.[key]?.label) || key || 'Not set';
  }

  whatsLink(whats: string): string {
    return 'https://wa.me/' + whats.replace(/[^0-9]/g, '');
  }

  activate(a: Agency, plan: string, months: number): void {
    this.error.set('');
    const end = new Date();
    end.setMonth(end.getMonth() + months);
    this.api.updateSubscription(a.id, { plan, status: 'active', current_period_end: end.toISOString() }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('Could not activate the account.'),
    });
  }

  private reduced(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private animateIn(): void {
    if (this.reduced()) return;
    const el = this.host.nativeElement as HTMLElement;
    gsap.from(el.querySelectorAll('.head, .bar'), { y: 14, opacity: 0, duration: 0.45, stagger: 0.08, ease: 'power2.out' });
  }

  private animateKpis(): void {
    const el = this.host.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('.kpi');
    const nums = el.querySelectorAll<HTMLElement>('.n');
    if (this.reduced()) {
      nums.forEach((n) => (n.textContent = n.dataset['n'] ?? '0'));
      return;
    }
    gsap.from(cards, { y: 16, opacity: 0, duration: 0.5, stagger: 0.07, ease: 'power2.out' });
    nums.forEach((n) => {
      const target = Number(n.dataset['n'] ?? 0);
      const o = { v: 0 };
      gsap.to(o, { v: target, duration: 0.9, ease: 'power1.out', onUpdate: () => (n.textContent = String(Math.round(o.v))) });
    });
  }

  private animateRows(): void {
    if (this.reduced()) return;
    const rows = (this.host.nativeElement as HTMLElement).querySelectorAll('.row.item');
    gsap.from(rows, { y: 10, opacity: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out' });
  }

  periodLabel(a: Agency): string {
    const end = a.subscription?.current_period_end;
    if (!end) return 'No period';
    return new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  periodClass(a: Agency): string {
    const end = a.subscription?.current_period_end;
    if (!end) return 'none';
    const ms = new Date(end).getTime() - Date.now();
    if (ms < 0) return 'off';
    if (ms < 7 * 24 * 3600 * 1000) return 'due';
    return 'ok';
  }

  /** Extend the paid period from today by the chosen months, keeping plan and payment status. */
  setPeriod(a: Agency, months: number): void {
    this.error.set('');
    const end = new Date();
    end.setMonth(end.getMonth() + months);
    this.api.updateSubscription(a.id, {
      plan: a.subscription?.plan ?? 'starter',
      status: a.subscription?.status ?? 'active',
      current_period_end: end.toISOString(),
    }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('Could not set the period.'),
    });
  }

  pct(n: number, total: number): number {
    return total > 0 ? Math.round((n / total) * 100) : 0;
  }

  clickList(st: SiteAnalytics): { key: string; clicks: number }[] {
    return Object.entries(st.clicks).map(([key, v]) => ({ key, clicks: v.clicks }));
  }

  setDays(d: number): void {
    this.days = d;
    this.loadSite();
  }

  loadSite(): void {
    this.api.siteAnalytics(this.days).subscribe({
      next: (s) => {
        this.site.set(s);
        setTimeout(() => this.animateFunnel());
      },
      error: () => this.error.set('Could not load landing page numbers.')
    });
  }

  private animateFunnel(): void {
    const fills = (this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.fill');
    fills.forEach((f) => {
      const w = `${f.dataset['w'] ?? 0}%`;
      if (this.reduced()) f.style.width = w;
      else gsap.to(f, { width: w, duration: 0.8, ease: 'power2.out' });
    });
  }

  refreshOverview(): void {
    this.api.overview().subscribe({
      next: (o) => {
        this.overview.set(o);
        setTimeout(() => this.animateKpis());
      },
      error: () => this.error.set('Could not load the overview.')
    });
  }

  load(): void {
    this.api.agencies(this.query, this.statusFilter).subscribe({
      next: (a) => {
        this.agencies.set(a);
        setTimeout(() => this.animateRows());
      },
      error: () => this.error.set('Could not load agencies.')
    });
  }

  private replace(a: Agency): void {
    this.agencies.update((list) => list.map((x) => (x.id === a.id ? a : x)));
    this.refreshOverview();
  }

  save(a: Agency, plan: string, status: string): void {
    this.error.set('');
    this.api.updateSubscription(a.id, { plan, status }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('Could not save the subscription.')
    });
  }

  toggle(a: Agency): void {
    this.error.set('');
    const suspend = a.account_status === 'active' || !a.account_status;
    this.api.setSuspended(a.id, suspend).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('This account cannot be changed.')
    });
  }
}
