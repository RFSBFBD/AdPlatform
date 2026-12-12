import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, Agency, Overview } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { ADMIN_UI } from '../admin-ui';


/** Every agency on one page, one card each: plan, payment status, period, ad accounts, AI credits, access. */
@Component({
  selector: 'app-admin-agencies',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe, IconComponent],
  template: `
    <div class="stack">
      @if (error()) { <div class="err">{{ error() }}</div> }

      @if (pending().length) {
        <section class="card pending">
          <div class="card-h">
            <h3>{{ 'adm.ag_pending' | t }}</h3>
            <span class="pill warn">{{ pending().length }}</span>
          </div>
          <p class="hint">{{ 'adm.ag_pending_hint' | t }}</p>
          <div class="pending-grid">
            @for (a of pending(); track a.id) {
              <article class="pcard">
                <div class="phead">
                  <b>{{ a.name }}</b>
                  <span class="small muted ltr">{{ a.email }}</span>
                </div>
                <div class="kv">
                  <span class="k">{{ 'adm.ag_plan_asked' | t }}</span>
                  <span class="v">{{ planLabel(a.subscription?.plan) }}</span>
                </div>
                <div class="pact">
                  <select [(ngModel)]="pendingPlan[a.id]" [attr.aria-label]="'adm.ag_plan' | t">
                    @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
                  </select>
                  <label class="days">
                    <input type="number" min="1" max="90" [(ngModel)]="pendingDays[a.id]" [attr.aria-label]="'adm.ag_trial_days' | t" />
                    <span class="small muted">{{ 'adm.ag_day_unit' | t }}</span>
                  </label>
                  <button type="button" class="btn primary sm" (click)="activate(a)">
                    {{ 'adm.ag_start_trial' | t }}
                  </button>
                  <button type="button" class="btn sm danger" (click)="askDelete(a)">{{ 'adm.ag_delete' | t }}</button>
                </div>
                @if (deletingId() === a.id) {
                  <div class="delbox" role="alertdialog">
                    <p class="delh">{{ 'adm.ag_delete_warn' | t }}</p>
                    <label class="field">
                      <span>{{ 'adm.ag_delete_confirm_label' | t: { name: a.name } }}</span>
                      <input dir="auto" [ngModel]="confirmText()" (ngModelChange)="confirmText.set($event)" [attr.placeholder]="a.name" />
                    </label>
                    <div class="delactions">
                      <button type="button" class="btn sm danger" [disabled]="busy() || confirmText().trim().toLowerCase() !== a.name.trim().toLowerCase()" (click)="doDelete(a)">
                        {{ 'adm.ag_delete_yes' | t }}
                      </button>
                      <button type="button" class="btn sm" (click)="cancelDelete()">{{ 'adm.cancel' | t }}</button>
                    </div>
                  </div>
                }
                @if (a.subscription?.whatsapp) {
                  <a class="btn sm whats" [href]="whatsLink(a.subscription!.whatsapp!)" target="_blank" rel="noopener">
                    WhatsApp {{ a.subscription!.whatsapp }}
                  </a>
                }
              </article>
            }
          </div>
        </section>
      }

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.ag_all' | t }}</h3>
          <span class="small muted">{{ 'adm.ag_showing' | t: { n: agencies().length } }}</span>
        </div>
        <div class="toolbar">
          <input type="search" [(ngModel)]="query" (ngModelChange)="load()" [placeholder]="'adm.ag_search' | t" [attr.aria-label]="'adm.ag_search' | t" />
          <select [(ngModel)]="statusFilter" (ngModelChange)="load()" [attr.aria-label]="'adm.ag_filter' | t">
            <option value="">{{ 'adm.ag_all_statuses' | t }}</option>
            <option value="locked">{{ 'adm.ag_locked' | t }}</option>
            <option value="none">{{ 'adm.k_none' | t }}</option>
            @for (s of statuses(); track s) { <option [value]="s">{{ s }}</option> }
          </select>
          <button type="button" class="btn" (click)="load()">
            <app-icon name="refresh" [size]="15"></app-icon>
            {{ 'adm.refresh' | t }}
          </button>
        </div>
      </section>

      @if (loading()) {
        <div class="loading">{{ 'adm.loading' | t }}</div>
      }

      <div class="cards">
        @for (a of agencies(); track a.id) {
          <article class="acard">
            <header class="ahead">
              <div class="aid">
                <b>{{ a.name }}</b>
                <span class="small muted ltr">{{ a.email }}</span>
                <span class="small muted">{{ 'adm.ag_joined' | t }} {{ a.created_at | date: 'd MMM y' }}</span>
              </div>
              <div class="aright">
                <em class="pill" [ngClass]="a.account_status === 'active' || !a.account_status ? 'ok' : 'off'">
                  {{ a.account_status || 'active' }}
                </em>
                <button type="button" class="btn sm" (click)="toggle(a)">
                  {{ a.account_status === 'active' || !a.account_status ? ('adm.ag_suspend' | t) : ('adm.ag_reactivate' | t) }}
                </button>
                <button type="button" class="btn sm danger" (click)="askDelete(a)">{{ 'adm.ag_delete' | t }}</button>
              </div>
            </header>

            @if (deletingId() === a.id) {
              <div class="delbox" role="alertdialog" aria-labelledby="delh">
                <p id="delh" class="delh">{{ 'adm.ag_delete_warn' | t }}</p>
                <label class="field">
                  <span>{{ 'adm.ag_delete_confirm_label' | t: { name: a.name } }}</span>
                  <input dir="auto" [ngModel]="confirmText()" (ngModelChange)="confirmText.set($event)" [attr.placeholder]="a.name" />
                </label>
                <div class="delactions">
                  <button type="button" class="btn sm danger" [disabled]="busy() || confirmText().trim().toLowerCase() !== a.name.trim().toLowerCase()" (click)="doDelete(a)">
                    {{ 'adm.ag_delete_yes' | t }}
                  </button>
                  <button type="button" class="btn sm" (click)="cancelDelete()">{{ 'adm.cancel' | t }}</button>
                </div>
              </div>
            }

            <div class="agrid">
              <label class="field">
                <span>{{ 'adm.ag_plan' | t }}</span>
                <select [ngModel]="a.subscription?.plan ?? ''" (ngModelChange)="save(a, $event, a.subscription?.status ?? 'trial')">
                  <option value="" disabled>{{ 'adm.ag_not_set' | t }}</option>
                  @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
                </select>
              </label>

              <label class="field">
                <span>{{ 'adm.ag_payment' | t }}</span>
                <select [ngModel]="a.subscription?.status ?? ''" (ngModelChange)="save(a, a.subscription?.plan ?? 'trial', $event)">
                  <option value="" disabled>{{ 'adm.ag_not_set' | t }}</option>
                  @for (s of statuses(); track s) { <option [value]="s">{{ s }}</option> }
                </select>
              </label>

              <div class="field">
                <span>{{ 'adm.ag_accounts' | t }}</span>
                <div class="acc">
                  <b class="num" [class.over]="a.subscription?.over_limit">{{ a.ad_accounts }}</b>
                  @if (a.subscription && a.subscription.max_ad_accounts !== null) {
                    <span class="small muted">/ {{ a.subscription.max_ad_accounts }}</span>
                    <span class="track slim"><i class="fill" [style.width.%]="limitPct(a)"></i></span>
                  } @else {
                    <span class="small muted">{{ 'adm.ag_no_limit' | t }}</span>
                  }
                </div>
              </div>

              <div class="field">
                <span>{{ 'adm.ag_period' | t }}</span>
                <div class="period">
                  <em class="pill" [ngClass]="periodClass(a)">{{ periodLabel(a) }}</em>
                  <div class="pact">
                    <label class="days">
                      <input type="number" #rowDays min="1" max="365" [value]="a.subscription?.status === 'trial' ? trialDays : 30" [attr.aria-label]="'adm.ag_period_days' | t" />
                      <span class="small muted">{{ 'adm.ag_day_unit' | t }}</span>
                    </label>
                    <button type="button" class="btn sm" (click)="setPeriod(a, +rowDays.value)">{{ 'adm.ag_set' | t }}</button>
                  </div>
                </div>
              </div>

              <div class="field span2">
                <span>{{ 'adm.ag_credits' | t }}</span>
                @if (a.subscription?.credits; as c) {
                  <div class="credits">
                    @if (c.unlimited) {
                      <em class="pill gold">{{ 'adm.ag_unlimited' | t }}</em>
                    } @else {
                      <span class="small">{{ 'adm.ag_used_left' | t: { used: c.used, left: c.balance ?? 0 } }}</span>
                      <span class="track slim"><i class="fill gold" [style.width.%]="creditPct(c.used, c.balance)"></i></span>
                    }
                    <div class="cadj">
                      <input type="number" #crDelta [placeholder]="'adm.ag_delta' | t" [attr.aria-label]="'adm.ag_delta' | t" />
                      <input type="text" #crNote [placeholder]="'adm.ag_reason' | t" [attr.aria-label]="'adm.ag_reason' | t" maxlength="300" />
                      <button type="button" class="btn sm" (click)="adjustCredits(a, +crDelta.value, crNote.value); crDelta.value = ''; crNote.value = ''">
                        {{ 'adm.ag_adjust' | t }}
                      </button>
                    </div>
                  </div>
                } @else {
                  <span class="small muted">{{ 'adm.ag_no_credits' | t }}</span>
                }
              </div>
            </div>
          </article>
        } @empty {
          @if (!loading()) { <div class="empty">{{ 'adm.ag_empty' | t }}</div> }
        }
      </div>
    </div>
  `,
  styles: [ADMIN_UI, `
    .pending { border-color: #f0d6a8; background: #fffaf2; }
    .pending-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); margin-top: 12px; }
    .pcard { display: grid; gap: 10px; padding: 14px; border: 1px solid #f2e2c8; border-radius: 14px; background: #fffdfb; }
    .phead { display: grid; gap: 2px; }
    .pact { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .pact select { flex: 1 1 90px; }
    .days { display: flex; align-items: center; gap: 6px; }
    .days input { width: 76px; }
    .whats { color: #0b6b3a; border-color: #bfe3cd; text-decoration: none; justify-content: center; }

    .cards { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(520px, 1fr)); }
    .acard { display: grid; gap: 14px; padding: 16px 18px; background: #fffdfb; border: 1px solid #efe3d8; border-radius: 16px; box-shadow: 0 1px 2px rgba(74, 14, 39, .04); }
    .ahead { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .aid { display: grid; gap: 1px; }
    .aid b { font-size: 15px; }
    .aright { display: flex; align-items: center; gap: 8px; }
    .agrid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); }
    .span2 { grid-column: 1 / -1; }
    .acc { display: flex; align-items: center; gap: 8px; font-size: 13px; }
    .acc b { font-size: 16px; }
    .acc .over { color: #b42318; }
    .track.slim { height: 7px; flex: 1; min-width: 60px; }
    .period { display: grid; gap: 8px; }
    .period .pill { justify-self: start; }
    .credits { display: grid; gap: 8px; }
    .cadj { display: flex; gap: 8px; flex-wrap: wrap; }
    .cadj input[type='number'] { width: 96px; }
    .cadj input[type='text'] { flex: 1 1 160px; }
    @media (max-width: 560px) { .cards { grid-template-columns: 1fr; } }
  `],
})
export class AdminAgenciesPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly changed = output<void>();

  readonly agencies = signal<Agency[]>([]);
  readonly overview = signal<Overview | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  /** The free trial is counted in days: the server default is 3 (PLATFORM_TRIAL_DAYS). */
  readonly trialDays = 3;

  query = '';
  statusFilter = '';
  pendingPlan: Record<number, string> = {};
  pendingDays: Record<number, number> = {};

  readonly pending = computed(() =>
    this.agencies().filter((a) => a.subscription?.status === 'pending' || a.account_status === 'pending'),
  );

  ngOnInit(): void {
    this.loadOverview();
    this.load();
  }

  private loadOverview(): void {
    this.api.overview().subscribe({ next: (o) => this.overview.set(o), error: () => undefined });
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    const lockedOnly = this.statusFilter === 'locked';
    this.api.agencies(this.query, lockedOnly ? '' : this.statusFilter, lockedOnly).subscribe({
      next: (list) => {
        this.agencies.set(list);
        for (const a of list) {
          if (this.pendingPlan[a.id] === undefined) this.pendingPlan[a.id] = a.subscription?.plan ?? 'starter';
          if (this.pendingDays[a.id] === undefined) this.pendingDays[a.id] = this.trialDays;
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(this.i18n.t('adm.err_agencies'));
      },
    });
  }

  statuses(): string[] {
    return this.overview()?.statuses ?? [];
  }

  planKeys(): string[] {
    return Object.keys(this.overview()?.plans ?? {});
  }

  planLabel(key: string | undefined): string {
    const row = key ? this.overview()?.plans?.[key] : undefined;
    return row?.label_ar || row?.label_en || row?.label || key || '—';
  }

  whatsLink(whats: string): string {
    return 'https://wa.me/' + whats.replace(/[^0-9]/g, '');
  }

  limitPct(a: Agency): number {
    const max = a.subscription?.max_ad_accounts ?? 0;
    return max > 0 ? Math.min(100, Math.round((a.ad_accounts / max) * 100)) : 0;
  }

  creditPct(used: number, left: number | null): number {
    const total = used + (left ?? 0);
    return total > 0 ? Math.round((used / total) * 100) : 0;
  }

  periodLabel(a: Agency): string {
    const s = a.subscription;
    const end = s?.status === 'trial' ? (s?.trial_ends_at ?? null) : (s?.current_period_end ?? null);
    if (!end) return this.i18n.t('adm.ag_no_period');
    return new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  periodClass(a: Agency): string {
    const s = a.subscription;
    const end = s?.status === 'trial' ? (s?.trial_ends_at ?? null) : (s?.current_period_end ?? null);
    if (!end) return 'none';
    const ms = new Date(end).getTime() - Date.now();
    if (ms < 0) return 'off';
    if (ms < 7 * 24 * 3600 * 1000) return 'warn';
    return 'ok';
  }

  /** Approving a sign-up opens the free trial: days, not months, and the clock starts now. */
  readonly deletingId = signal<number | null>(null);
  readonly confirmText = signal('');
  readonly busy = signal(false);

  askDelete(a: Agency): void {
    this.deletingId.set(a.id);
    this.confirmText.set('');
    this.error.set('');
  }

  cancelDelete(): void {
    this.deletingId.set(null);
    this.confirmText.set('');
  }

  doDelete(a: Agency): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.deleteAgency(a.id, this.confirmText()).subscribe({
      next: () => {
        this.busy.set(false);
        this.cancelDelete();
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(String(err?.error?.error?.message ?? this.i18n.t('adm.err_delete')));
      },
    });
  }

  activate(a: Agency): void {
    const plan = this.pendingPlan[a.id] ?? a.subscription?.plan ?? 'starter';
    const days = Math.max(1, Math.min(90, Number(this.pendingDays[a.id] ?? this.trialDays)));
    const end = new Date();
    end.setDate(end.getDate() + days);
    this.error.set('');
    this.api
      .updateSubscription(a.id, { plan, status: 'trial', trial_ends_at: end.toISOString(), current_period_end: null })
      .subscribe({
        next: (u) => this.replace(u),
        error: () => this.error.set(this.i18n.t('adm.err_activate')),
      });
  }

  save(a: Agency, plan: string, status: string): void {
    this.error.set('');
    this.api.updateSubscription(a.id, { plan, status }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.t('adm.err_save_sub')),
    });
  }

  /** Days from today. A trial moves trial_ends_at; a paying account moves current_period_end. */
  setPeriod(a: Agency, days: number): void {
    const span = Math.max(1, Math.min(365, Number(days) || this.trialDays));
    const end = new Date();
    end.setDate(end.getDate() + span);
    const status = a.subscription?.status ?? 'active';
    this.error.set('');
    this.api
      .updateSubscription(a.id, {
        plan: a.subscription?.plan ?? 'starter',
        status,
        ...(status === 'trial'
          ? { trial_ends_at: end.toISOString() }
          : { current_period_end: end.toISOString() }),
      })
      .subscribe({
        next: (u) => this.replace(u),
        error: () => this.error.set(this.i18n.t('adm.err_period')),
      });
  }

  adjustCredits(a: Agency, delta: number, note: string): void {
    this.error.set('');
    if (!delta || !note.trim()) {
      this.error.set(this.i18n.t('adm.err_credits_input'));
      return;
    }
    this.api.adjustCredits(a.id, delta, note.trim()).subscribe({
      next: () => this.load(),
      error: () => this.error.set(this.i18n.t('adm.err_credits')),
    });
  }

  toggle(a: Agency): void {
    const suspend = a.account_status === 'active' || !a.account_status;
    this.error.set('');
    this.api.setSuspended(a.id, suspend).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.t('adm.err_access')),
    });
  }

  private replace(a: Agency): void {
    this.agencies.update((list) => list.map((x) => (x.id === a.id ? a : x)));
    this.loadOverview();
    this.changed.emit();
  }
}
