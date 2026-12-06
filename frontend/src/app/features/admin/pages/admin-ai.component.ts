import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { ADMIN_UI } from '../admin-ui';
import { AdminService, AiScopeConfig, AiUsage, CustomerAiConfig } from '../admin.service';

/**
 * AI Center for the owner: two scopes that never mix, and a read-only usage report.
 *
 * - platform: the model the assistant uses. Paid by the platform key, never a customer's credits.
 * - customer: what each customer saved for their own account, paid by their plan credits.
 * - usage: this month's real ledger, by plan and by customer. Nothing on this page writes usage.
 */
@Component({
  selector: 'app-admin-ai',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe, IconComponent],
  template: `
    <div class="stack">
      @if (error()) { <div class="err">{{ error() }}</div> }

      <div class="chiprow">
        <button type="button" class="chip" [class.on]="tab() === 'platform'" (click)="tab.set('platform')">
          {{ 'adm.aic_tab_platform' | t }}
        </button>
        <button type="button" class="chip" [class.on]="tab() === 'customer'" (click)="tab.set('customer')">
          {{ 'adm.aic_tab_customer' | t }}
        </button>
        <button type="button" class="chip" [class.on]="tab() === 'usage'" (click)="tab.set('usage')">
          {{ 'adm.aic_tab_usage' | t }}
        </button>
        <button type="button" class="btn sm" (click)="load()">
          <app-icon name="refresh" [size]="15"></app-icon>
          {{ 'adm.refresh' | t }}
        </button>
      </div>

      @if (tab() === 'platform') {
        <section class="card">
          <div class="card-h">
            <h3>{{ 'adm.aic_platform_h' | t }}</h3>
            <span class="pill gold">{{ platform().length }}</span>
          </div>
          <p class="hint">{{ 'adm.aic_platform_hint' | t }}</p>

          @if (platform().length) {
            @for (c of platform(); track c.provider) {
              <div class="row-item">
                <div class="prow">
                  <b class="ltr">{{ c.provider }}</b>
                  <span class="pill" [class.ok]="c.is_active" [class.off]="!c.is_active">
                    {{ (c.is_active ? 'adm.aic_on' : 'adm.aic_off') | t }}
                  </span>
                  @if (!c.is_configured) { <span class="pill warn">{{ 'adm.aic_no_key' | t }}</span> }
                </div>
                <div class="grid3">
                  <div class="kv"><span class="k">{{ 'adm.aic_model' | t }}</span><span class="v ltr">{{ c.model || '—' }}</span></div>
                  <div class="kv"><span class="k">{{ 'adm.aic_base_url' | t }}</span><span class="v ltr">{{ c.base_url || '—' }}</span></div>
                  <div class="kv"><span class="k">{{ 'adm.aic_key' | t }}</span><span class="v ltr">{{ c.api_key_masked || '—' }}</span></div>
                  <div class="kv"><span class="k">{{ 'adm.aic_limit' | t }}</span><span class="v">{{ c.monthly_token_limit || ('adm.aic_unlimited' | t) }}</span></div>
                  <div class="kv"><span class="k">{{ 'adm.aic_tokens' | t }}</span><span class="v">{{ c.current_month_tokens }}</span></div>
                </div>
                <div class="toolbar">
                  <button type="button" class="btn sm" (click)="edit(c)">{{ 'adm.aic_edit' | t }}</button>
                  <button type="button" class="btn sm" [disabled]="busy()" (click)="test(c.provider)">{{ 'adm.aic_test' | t }}</button>
                  <button type="button" class="btn sm danger" [disabled]="busy()" (click)="remove(c.provider)">{{ 'adm.aic_delete' | t }}</button>
                </div>
              </div>
            }
          } @else {
            <div class="empty">{{ 'adm.aic_empty_platform' | t }}</div>
          }
        </section>

        <section class="card">
          <div class="card-h">
            <h3>{{ (editing() ? 'adm.aic_edit_h' : 'adm.aic_add_h') | t }}</h3>
          </div>
          <div class="form-grid">
            <label class="field">
              <span>{{ 'adm.aic_provider' | t }}</span>
              <select dir="ltr" [(ngModel)]="form.provider">
                @for (p of providerOptions(); track p) { <option [value]="p">{{ p }}</option> }
              </select>
            </label>
            <label class="field">
              <span>{{ 'adm.aic_model' | t }}</span>
              <input type="text" dir="ltr" [(ngModel)]="form.model" [placeholder]="'adm.aic_model_ph' | t" />
            </label>
            <label class="field">
              <span>{{ 'adm.aic_key' | t }}</span>
              <input type="password" dir="ltr" autocomplete="off" [(ngModel)]="form.api_key" [placeholder]="'adm.aic_key_ph' | t" />
            </label>
            @if (form.provider === 'custom') {
              <label class="field">
                <span>{{ 'adm.aic_base_url' | t }}</span>
                <input type="text" dir="ltr" [(ngModel)]="form.base_url" placeholder="https://" />
              </label>
            }
            <label class="field">
              <span>{{ 'adm.aic_limit' | t }}</span>
              <input type="number" min="1000" step="1000" [(ngModel)]="form.monthly_token_limit" />
            </label>
            <label class="field chk">
              <span>{{ 'adm.aic_active' | t }}</span>
              <input type="checkbox" [(ngModel)]="form.is_active" />
            </label>
          </div>
          <p class="hint">{{ 'adm.aic_provider_help' | t }}</p>
          <div class="toolbar">
            <button type="button" class="btn primary" [disabled]="busy() || !form.provider" (click)="save()">
              {{ busy() ? ('adm.aic_saving' | t) : ('adm.aic_save' | t) }}
            </button>
            @if (editing()) {
              <button type="button" class="btn" (click)="reset()">{{ 'adm.aic_cancel' | t }}</button>
            }
          </div>
          @if (msg()) { <p class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</p> }
        </section>
      }

      @if (tab() === 'customer') {
        <section class="card">
          <div class="card-h">
            <h3>{{ 'adm.aic_customer_h' | t }}</h3>
            <span class="pill gold">{{ customer().length }}</span>
          </div>
          <p class="hint">{{ 'adm.aic_customer_hint' | t }}</p>

          @if (customer().length) {
            <div class="wrap">
              <table class="tbl">
                <thead>
                  <tr>
                    <th>{{ 'adm.aic_agency' | t }}</th>
                    <th>{{ 'adm.aic_provider' | t }}</th>
                    <th>{{ 'adm.aic_model' | t }}</th>
                    <th>{{ 'adm.aic_state' | t }}</th>
                    <th>{{ 'adm.aic_limit' | t }}</th>
                    <th>{{ 'adm.aic_tokens' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of customer(); track c.id) {
                    <tr>
                      <td>
                        <div class="kv">
                          <span class="v">{{ c.agency || '—' }}</span>
                          <span class="k ltr">{{ c.email || '' }}</span>
                        </div>
                      </td>
                      <td class="ltr">{{ c.provider }}</td>
                      <td class="ltr">{{ c.model || '—' }}</td>
                      <td>
                        <span class="pill" [class.ok]="c.is_active" [class.off]="!c.is_active">
                          {{ (c.is_active ? 'adm.aic_on' : 'adm.aic_off') | t }}
                        </span>
                      </td>
                      <td>{{ c.monthly_token_limit || ('adm.aic_unlimited' | t) }}</td>
                      <td>{{ c.current_month_tokens }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty">{{ 'adm.aic_empty_customer' | t }}</div>
          }
        </section>
      }

      @if (tab() === 'usage') {
        @if (usage(); as u) {
          <section class="card">
            <div class="card-h">
              <h3>{{ 'adm.aic_usage_h' | t }}</h3>
              <span class="small muted ltr">{{ u.period }}</span>
            </div>
            <div class="kpi-grid">
              <div class="kpi">
                <span class="k">{{ 'adm.aic_totals_customers' | t }}</span>
                <b class="num">{{ u.totals.customers }}</b>
              </div>
              <div class="kpi">
                <span class="k">{{ 'adm.aic_credits_used' | t }}</span>
                <b class="num">{{ u.totals.credits_used }}</b>
              </div>
              <div class="kpi">
                <span class="k">{{ 'adm.aic_tokens' | t }}</span>
                <b class="num">{{ u.totals.tokens_this_month }}</b>
              </div>
            </div>
            <p class="hint">{{ 'adm.aic_usage_note' | t }}</p>
          </section>

          <section class="card">
            <div class="card-h"><h3>{{ 'adm.aic_by_plan' | t }}</h3></div>
            @if (u.by_plan.length) {
              <div class="wrap">
                <table class="tbl">
                  <thead>
                    <tr>
                      <th>{{ 'adm.aic_plan' | t }}</th>
                      <th>{{ 'adm.aic_customers' | t }}</th>
                      <th>{{ 'adm.aic_credits_used' | t }}</th>
                      <th>{{ 'adm.aic_tokens' | t }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of u.by_plan; track p.plan) {
                      <tr>
                        <td>{{ p.plan }}</td>
                        <td>{{ p.customers }}</td>
                        <td>{{ p.credits_used }}</td>
                        <td>{{ p.tokens_this_month }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <div class="empty">{{ 'adm.aic_empty_usage' | t }}</div>
            }
          </section>

          <section class="card">
            <div class="card-h"><h3>{{ 'adm.aic_by_customer' | t }}</h3></div>
            @if (u.by_customer.length) {
              <div class="wrap">
                <table class="tbl">
                  <thead>
                    <tr>
                      <th>{{ 'adm.aic_agency' | t }}</th>
                      <th>{{ 'adm.aic_plan' | t }}</th>
                      <th>{{ 'adm.aic_credits_used' | t }}</th>
                      <th>{{ 'adm.aic_credits_balance' | t }}</th>
                      <th>{{ 'adm.aic_tokens' | t }}</th>
                      <th>{{ 'adm.aic_provider' | t }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of u.by_customer; track row.id) {
                      <tr>
                        <td>
                          <div class="kv">
                            <span class="v">{{ row.name }}</span>
                            <span class="k ltr">{{ row.email }}</span>
                          </div>
                        </td>
                        <td>{{ row.plan || '—' }}</td>
                        <td>{{ row.credits_used }}</td>
                        <td>{{ row.unlimited ? ('adm.aic_unlimited' | t) : row.credits_balance }}</td>
                        <td>{{ row.tokens_this_month }}</td>
                        <td class="ltr">{{ row.providers.length ? row.providers.join(', ') : '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <div class="empty">{{ 'adm.aic_empty_usage' | t }}</div>
            }
          </section>
        } @else if (loading()) {
          <div class="loading">{{ 'adm.aic_loading' | t }}</div>
        }
      }
    </div>
  `,
  styles: [
    ADMIN_UI,
    `
      .prow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .prow b { font-size: 15px; }
      .wrap { overflow-x: auto; }
      .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
      .tbl th { text-align: start; font-size: 11.5px; color: #9a8890; font-weight: 600; padding: 8px 10px; border-bottom: 1px solid #f0e4d8; white-space: nowrap; }
      .tbl td { padding: 9px 10px; border-bottom: 1px solid #f7ede4; vertical-align: top; }
      .tbl tr:last-child td { border-bottom: 0; }
      .kpi .k { font-size: 11.5px; color: #9a8890; }
      .field.chk { align-items: start; }
    `,
  ],
})
export class AdminAiPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly tab = signal<'platform' | 'customer' | 'usage'>('platform');
  readonly platform = signal<AiScopeConfig[]>([]);
  readonly customer = signal<CustomerAiConfig[]>([]);
  readonly usage = signal<AiUsage | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly editing = signal(false);

  /**
   * The four providers the assistant gateway can actually talk to. A name outside this list
   * would be stored and then fail every call with "Unsupported assistant provider", so the
   * field is a selector, not free text. Anything else goes through "custom" (any endpoint
   * that speaks the OpenAI API) with its own base URL.
   */
  readonly presets = ['openai', 'anthropic', 'gemini', 'custom'];

  form = { provider: '', model: '', api_key: '', base_url: '', monthly_token_limit: null as number | null, is_active: true };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.aiCenter().subscribe({
      next: (r) => {
        this.platform.set(r.platform);
        this.customer.set(r.customer);
        this.loading.set(false);
        this.error.set('');
      },
      error: () => {
        this.loading.set(false);
        this.error.set(this.i18n.t('adm.aic_load_failed'));
      },
    });
    this.api.aiUsage().subscribe({ next: (u) => this.usage.set(u), error: () => undefined });
  }

  edit(c: AiScopeConfig): void {
    this.editing.set(true);
    this.msg.set('');
    this.bad.set(false);
    this.form = {
      provider: c.provider,
      model: c.model ?? '',
      api_key: '',
      base_url: c.base_url ?? '',
      monthly_token_limit: c.monthly_token_limit,
      is_active: c.is_active,
    };
  }

  reset(): void {
    this.editing.set(false);
    this.form = { provider: '', model: '', api_key: '', base_url: '', monthly_token_limit: null, is_active: true };
  }

  /** The four supported names, plus the row's own name when an older row holds something else. */
  providerOptions(): string[] {
    const current = this.form.provider;
    return current && !this.presets.includes(current) ? [...this.presets, current] : this.presets;
  }

  save(): void {
    const provider = this.form.provider.trim().toLowerCase();
    if (!provider) return;

    this.busy.set(true);
    this.msg.set('');
    this.bad.set(false);

    if (provider === 'custom' && !this.form.base_url.trim()) {
      this.busy.set(false);
      this.bad.set(true);
      this.msg.set(this.i18n.t('adm.aic_custom_url_required'));
      return;
    }

    const body: { api_key?: string; model?: string; base_url?: string; is_active?: boolean; monthly_token_limit?: number } = {
      is_active: this.form.is_active,
    };
    if (this.form.model.trim()) body.model = this.form.model.trim();
    if (this.form.api_key.trim()) body.api_key = this.form.api_key.trim();
    if (this.form.base_url.trim()) body.base_url = this.form.base_url.trim();
    if (this.form.monthly_token_limit) body.monthly_token_limit = Number(this.form.monthly_token_limit);

    this.api.savePlatformAi(provider, body).subscribe({
      next: () => {
        this.busy.set(false);
        this.reset();
        this.msg.set(this.i18n.t('adm.aic_saved'));
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.bad.set(true);
        this.msg.set(err?.error?.error?.message || err?.error?.message || this.i18n.t('adm.aic_save_failed'));
      },
    });
  }

  test(provider: string): void {
    this.busy.set(true);
    this.msg.set('');
    this.bad.set(false);
    this.api.testPlatformAi(provider).subscribe({
      next: (res) => {
        this.busy.set(false);
        const ms = res.result?.latency_ms ? ` (${res.result.latency_ms}ms)` : '';
        this.msg.set(this.i18n.t('adm.aic_tested_ok') + ms);
      },
      error: (err) => {
        this.busy.set(false);
        this.bad.set(true);
        this.msg.set(err?.error?.message || this.i18n.t('adm.aic_tested_bad'));
      },
    });
  }

  remove(provider: string): void {
    if (!confirm(this.i18n.t('adm.aic_confirm_delete'))) return;

    this.busy.set(true);
    this.msg.set('');
    this.bad.set(false);
    this.api.deletePlatformAi(provider).subscribe({
      next: () => {
        this.busy.set(false);
        this.msg.set(this.i18n.t('adm.aic_deleted'));
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.bad.set(true);
        this.msg.set(this.i18n.t('adm.aic_save_failed'));
      },
    });
  }
}
