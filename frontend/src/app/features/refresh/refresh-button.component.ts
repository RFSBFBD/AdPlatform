import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';

/** One account's outcome from a refresh, as the API reports it. */
interface RefreshRow {
  id: number;
  client_id: number | null;
  provider: string;
  account_name: string;
  status: string;
  result: string;
  message: string | null;
  duration_ms: number;
  retry_after_seconds: number | null;
  last_synced_at: string | null;
}

interface RefreshResult {
  started_at: string;
  finished_at: string;
  elapsed_ms: number;
  accounts: RefreshRow[];
  summary: { accounts: number; succeeded: number; failed: number; needs_reconnect: number; cooling_down: number };
  or: Record<string, unknown> | null;
  or_error: string | null;
  or_computed_at: string | null;
}

/**
 * The client's own "refresh the numbers" action.
 *
 * One press pulls every ad account of the selected workspace, and the OR decision is
 * computed on what came back. The workspace comes from the client switcher and travels
 * in the request interceptor, so this can never reach another workspace's accounts.
 */
@Component({
  selector: 'app-refresh-button',
  standalone: true,
  imports: [TPipe, CommonModule],
  template: `
    <section class="rf">
      <header>
        <div>
          <h3>{{ 'refresh.title' | t }}</h3>
          <p class="hint">{{ 'refresh.hint' | t }}</p>
        </div>
        @if (canRefresh) {
          <button type="button" class="go" (click)="run()" [disabled]="busy()">
            {{ busy() ? ('refresh.working' | t) : ('refresh.button' | t) }}
          </button>
        }
      </header>

      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

      @if (result(); as r) {
        <div class="sum">
          <span class="chip ok">{{ 'refresh.succeeded' | t }}: {{ r.summary.succeeded }}</span>
          @if (r.summary.failed) { <span class="chip bad">{{ 'refresh.failed' | t }}: {{ r.summary.failed }}</span> }
          @if (r.summary.needs_reconnect) { <span class="chip warn">{{ 'refresh.needs_reconnect' | t }}: {{ r.summary.needs_reconnect }}</span> }
          @if (r.summary.cooling_down) { <span class="chip">{{ 'refresh.cooling' | t }}: {{ r.summary.cooling_down }}</span> }
          <span class="chip">{{ 'refresh.elapsed' | t }}: {{ (r.elapsed_ms / 1000).toFixed(1) }} {{ 'refresh.second' | t }}</span>
        </div>

        @for (row of r.accounts; track row.id) {
          <article class="row" [class.bad-row]="row.result !== 'success'">
            <span class="prov">{{ row.provider }}</span>
            <span class="nm">{{ row.account_name }}</span>
            <span class="res" [class.bad]="row.result !== 'success'">{{ label(row.result) }}</span>
            <span class="hint">{{ 'refresh.duration' | t }}: {{ row.duration_ms }} ms</span>
            @if (row.last_synced_at) { <span class="hint">{{ 'refresh.last_update' | t }}: {{ when(row.last_synced_at) }}</span> }
            @if (row.retry_after_seconds) { <span class="hint">{{ row.retry_after_seconds }} {{ 'refresh.second' | t }}</span> }
            @if (row.message) { <p class="msg">{{ row.message }}</p> }
          </article>
        } @empty {
          <p class="hint">{{ 'refresh.no_accounts' | t }}</p>
        }

        @if (r.or_error) { <p class="err">{{ 'refresh.or_failed' | t }}</p> }
        @if (orView(r.or); as or) {
          <div class="or">
            <strong>{{ 'refresh.or_title' | t }}</strong>
            @if (or.window) { <span class="chip">{{ 'refresh.or_window' | t }}: {{ or.window }}</span> }
            @if (or.budget) { <span class="chip">{{ 'refresh.or_budget' | t }}: {{ or.budget }}</span> }
            @if (or.status) { <span class="chip">{{ 'refresh.or_status' | t }}: {{ or.status }}</span> }
            @if (or.abstain) { <p class="msg">{{ 'refresh.or_abstain' | t }}: {{ or.abstain }}</p> }
          </div>
        }
      }
    </section>
  `,
  styles: [`
    .rf { display: grid; gap: 10px; border: 1px solid var(--border, #e4e7ec); border-radius: 12px; padding: 14px; margin-bottom: 16px; }
    header { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; }
    h3 { margin: 0 0 4px; font-size: 15px; }
    .go { font-weight: 600; padding: 8px 14px; border-radius: 8px; cursor: pointer; }
    .go:disabled { opacity: .6; cursor: progress; }
    .sum, .or { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .chip { font-size: 12px; border: 1px solid var(--border, #e4e7ec); border-radius: 999px; padding: 2px 8px; }
    .chip.ok { border-color: #12b76a; }
    .chip.bad { border-color: #f04438; }
    .chip.warn { border-color: #f79009; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; border: 1px solid var(--border, #e4e7ec); border-radius: 10px; padding: 8px 10px; }
    .row.bad-row { border-color: #f79009; }
    .prov { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; opacity: .7; }
    .nm { font-weight: 600; }
    .res { font-size: 12px; }
    .res.bad { color: #b42318; }
    .msg { margin: 0; width: 100%; font-size: 12px; opacity: .85; }
    .hint { margin: 0; opacity: .75; font-size: 13px; }
    .err { color: #b42318; margin: 0; }
  `]
})
export class RefreshButtonComponent {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  readonly canRefresh = this.auth.hasPermission('manage-accounts');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly result = signal<RefreshResult | null>(null);

  private readonly labels: Record<string, string> = {
    success: 'refresh.r_success',
    failed: 'refresh.r_failed',
    needs_reconnect: 'refresh.r_needs_reconnect',
    rate_limited: 'refresh.r_rate_limited',
    cooling_down: 'refresh.r_cooling_down',
  };

  label(result: string): string {
    return this.i18n.t(this.labels[result] ?? 'refresh.r_failed');
  }

  when(iso: string): string {
    return iso.slice(0, 16).replace('T', ' ');
  }

  /** The OR payload is wide; only what this bar can state without guessing is shown. */
  orView(or: Record<string, unknown> | null): { window?: string; budget?: string; status?: string; abstain?: string } | null {
    if (!or) return null;
    const window = or['window'] as { start?: string; end?: string } | undefined;
    const budget = or['total_budget'];
    const status = or['status'] ?? (or['gates'] as Record<string, unknown> | undefined)?.['status'];
    const abstain = or['abstain_reason'] ?? or['reason'];

    return {
      window: window?.start && window?.end ? `${window.start} → ${window.end}` : undefined,
      budget: typeof budget === 'number' ? String(budget) : undefined,
      status: typeof status === 'string' ? status : undefined,
      abstain: typeof abstain === 'string' ? abstain : undefined,
    };
  }

  run(): void {
    this.busy.set(true);
    this.error.set('');
    this.http.post<{ data: RefreshResult }>('/api/v1/workspace/refresh', {}).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.result.set(r.data ?? null);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        const body = (e as { error?: { error?: { message?: string; retry_after_seconds?: number } } })?.error;
        const err = body?.error;
        this.error.set(err?.message ? (err.retry_after_seconds ? `${err.message} (${err.retry_after_seconds})` : err.message) : this.i18n.t('refresh.done'));
      },
    });
  }
}
