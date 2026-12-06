import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, DiscountRow } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';

/** Discount codes: percentage, expiry and usage cap, checked by the customer at signup. */
@Component({
  selector: 'app-admin-discounts',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  template: `
    <div class="stack">
      @if (msg()) { <div class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</div> }

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.dc_title' | t }}</h3>
          <button type="button" class="btn primary sm" (click)="addOpen.set(!addOpen())">{{ 'adm.dc_add' | t }}</button>
        </div>
        <p class="hint">{{ 'adm.dc_hint' | t }}</p>

        @if (addOpen()) {
          <div class="form-grid newrow">
            <label class="field"><span>{{ 'adm.dc_code' | t }}</span>
              <input type="text" [(ngModel)]="draft.code" dir="ltr" placeholder="LAUNCH20" />
            </label>
            <label class="field"><span>{{ 'adm.dc_percent' | t }}</span>
              <input type="number" [(ngModel)]="draft.percent" min="1" max="100" />
            </label>
            <label class="field"><span>{{ 'adm.dc_max_uses' | t }}</span>
              <input type="number" [(ngModel)]="draft.max_uses" />
            </label>
            <label class="field"><span>{{ 'adm.dc_expires' | t }}</span>
              <input type="date" [(ngModel)]="draft.expires_at" />
            </label>
            <button type="button" class="btn gold" [disabled]="!draft.code || !draft.percent || busy()" (click)="create()">
              {{ 'adm.dc_create' | t }}
            </button>
          </div>
        }
      </section>

      <section class="card">
        @if (loading()) {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        } @else if (rows().length) {
          <table class="t">
            <thead>
              <tr>
                <th>{{ 'adm.dc_code' | t }}</th>
                <th>{{ 'adm.dc_percent' | t }}</th>
                <th>{{ 'adm.dc_expires' | t }}</th>
                <th>{{ 'adm.dc_max_uses' | t }}</th>
                <th>{{ 'adm.dc_uses' | t }}</th>
                <th>{{ 'adm.dc_active' | t }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (d of rows(); track d.id) {
                <tr>
                  <td class="ltr"><b>{{ d.code }}</b></td>
                  <td><input class="cell" type="number" [(ngModel)]="d.percent" [attr.aria-label]="'adm.dc_percent' | t" /></td>
                  <td><input class="cell" type="date" [ngModel]="dateOnly(d.expires_at)" (ngModelChange)="d.expires_at = $event" [attr.aria-label]="'adm.dc_expires' | t" /></td>
                  <td><input class="cell" type="number" [(ngModel)]="d.max_uses" [attr.aria-label]="'adm.dc_max_uses' | t" /></td>
                  <td class="num">{{ d.uses }}</td>
                  <td><input type="checkbox" [(ngModel)]="d.is_active" [attr.aria-label]="'adm.dc_active' | t" /></td>
                  <td class="acts">
                    <button type="button" class="btn primary sm" [disabled]="busy()" (click)="save(d)">{{ 'adm.dc_save' | t }}</button>
                    <button type="button" class="btn danger sm" [disabled]="busy()" (click)="remove(d)">{{ 'adm.dc_delete' | t }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <div class="empty">{{ 'adm.dc_empty' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .newrow { margin-top: 12px; padding-top: 12px; border-top: 1px solid #f2e6da; }
    .cell { width: 100%; max-width: 130px; padding: 6px 8px; }
    .acts { display: flex; gap: 6px; }
  `],
})
export class AdminDiscountsPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly rows = signal<DiscountRow[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly addOpen = signal(false);

  draft: Partial<DiscountRow> = { code: '', percent: 10, max_uses: null, expires_at: null };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.discounts().subscribe({
      next: (d) => {
        this.rows.set(d);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.flash('adm.err_discounts', true);
      },
    });
  }

  dateOnly(value: string | null): string {
    return value ? value.slice(0, 10) : '';
  }

  create(): void {
    this.busy.set(true);
    this.api.createDiscount(this.draft).subscribe({
      next: () => {
        this.busy.set(false);
        this.addOpen.set(false);
        this.draft = { code: '', percent: 10, max_uses: null, expires_at: null };
        this.flash('adm.dc_created', false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.error?.message || this.i18n.t('adm.err_save'), true);
      },
    });
  }

  save(d: DiscountRow): void {
    this.busy.set(true);
    this.api.updateDiscount(d.id, d).subscribe({
      next: () => {
        this.busy.set(false);
        this.flash('adm.dc_saved', false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.error?.message || this.i18n.t('adm.err_save'), true);
      },
    });
  }

  remove(d: DiscountRow): void {
    this.busy.set(true);
    this.api.deleteDiscount(d.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.flash('adm.dc_deleted', false);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.error?.message || this.i18n.t('adm.err_save'), true);
      },
    });
  }

  private flash(text: string, isBad: boolean): void {
    this.bad.set(isBad);
    this.msg.set(isBad ? text : this.i18n.t(text));
  }
}
