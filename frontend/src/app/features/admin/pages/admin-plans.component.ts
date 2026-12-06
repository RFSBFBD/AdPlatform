import { Component, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminPlan, AdminService } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';

type LimitField = 'workspaces' | 'seats' | 'platforms' | 'ai_credits';

/** Plans editor: one card per plan, the limits editable in place, and an empty limit means unlimited. */
@Component({
  selector: 'app-admin-plans',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  template: `
    <div class="stack">
      @if (msg()) { <div class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</div> }

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.pl_title' | t }}</h3>
          <button type="button" class="btn primary sm" (click)="addOpen.set(!addOpen())">{{ 'adm.pl_add' | t }}</button>
        </div>
        <p class="hint">{{ 'adm.pl_hint' | t }}</p>

        @if (addOpen()) {
          <div class="form-grid newplan">
            <label class="field"><span>{{ 'adm.pl_key' | t }}</span>
              <input type="text" [(ngModel)]="draft.key" dir="ltr" placeholder="starter" />
            </label>
            <label class="field"><span>{{ 'adm.pl_label_ar' | t }}</span>
              <input type="text" [(ngModel)]="draft.label_ar" />
            </label>
            <label class="field"><span>{{ 'adm.pl_label_en' | t }}</span>
              <input type="text" [(ngModel)]="draft.label_en" dir="ltr" />
            </label>
            <label class="field"><span>{{ 'adm.pl_price' | t }}</span>
              <input type="number" [(ngModel)]="draft.price_egp" />
            </label>
            <button type="button" class="btn gold" [disabled]="!draft.key || !draft.label_ar || !draft.label_en || busy()" (click)="create()">
              {{ 'adm.pl_create' | t }}
            </button>
          </div>
        }
      </section>

      @if (loading()) {
        <div class="loading">{{ 'adm.loading' | t }}</div>
      }

      <div class="pgrid">
        @for (p of plans(); track p.id) {
          <article class="pcard" [class.off]="!p.is_active">
            <header class="phead">
              <div class="pt">
                <b>{{ p.label_ar || p.key }}</b>
                <span class="small muted ltr">{{ p.key }}</span>
              </div>
              <div class="pflags">
                @if (p.is_featured) { <em class="pill gold">{{ 'adm.pl_featured' | t }}</em> }
                <em class="pill" [class.ok]="p.is_active" [class.none]="!p.is_active">
                  {{ (p.is_active ? 'adm.pl_on' : 'adm.pl_off') | t }}
                </em>
              </div>
            </header>

            <div class="pform">
              <label class="field"><span>{{ 'adm.pl_label_ar' | t }}</span>
                <input type="text" [(ngModel)]="p.label_ar" />
              </label>
              <label class="field"><span>{{ 'adm.pl_label_en' | t }}</span>
                <input type="text" [(ngModel)]="p.label_en" dir="ltr" />
              </label>
              <label class="field"><span>{{ 'adm.pl_price' | t }}</span>
                <input type="number" [(ngModel)]="p.price_egp" />
              </label>
              <label class="field"><span>{{ 'adm.pl_max_accounts' | t }}</span>
                <input type="number" [(ngModel)]="p.max_ad_accounts" />
              </label>

              @for (f of limitFields; track f) {
                <div class="field">
                  <span>{{ limitLabel(f) | t }}</span>
                  <div class="lim">
                    <input type="number" [(ngModel)]="p[f]" [disabled]="p[f] === null" [attr.aria-label]="limitLabel(f) | t" />
                    <button
                      type="button"
                      class="inf"
                      [class.on]="p[f] === null"
                      [attr.aria-pressed]="p[f] === null"
                      [title]="'adm.pl_unlimited' | t"
                      (click)="toggleUnlimited(p, f)"
                    >∞</button>
                  </div>
                </div>
              }
            </div>

            <div class="pchecks">
              <label class="chk"><input type="checkbox" [(ngModel)]="p.is_featured" /> {{ 'adm.pl_featured' | t }}</label>
              <label class="chk"><input type="checkbox" [(ngModel)]="p.is_active" /> {{ 'adm.pl_active' | t }}</label>
            </div>

            <footer class="pfoot">
              <button type="button" class="btn primary sm" [disabled]="busy()" (click)="save(p)">{{ 'adm.pl_save' | t }}</button>
              <button type="button" class="btn danger sm" [disabled]="busy()" (click)="remove(p)">{{ 'adm.pl_delete' | t }}</button>
            </footer>
          </article>
        } @empty {
          @if (!loading()) { <div class="empty">{{ 'adm.pl_empty' | t }}</div> }
        }
      </div>
    </div>
  `,
  styles: [ADMIN_UI, `
    .newplan { margin-top: 12px; padding-top: 12px; border-top: 1px solid #f2e6da; }
    .pgrid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); }
    .pcard { display: grid; gap: 12px; padding: 16px 18px; background: #fffdfb; border: 1px solid #efe3d8; border-radius: 16px; }
    .pcard.off { background: #fbf7f3; }
    .phead { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
    .pt { display: grid; gap: 1px; }
    .pt b { font-size: 15px; }
    .pflags { display: flex; gap: 6px; flex-wrap: wrap; }
    .pform { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); min-width: 0; }
    .lim { display: flex; gap: 6px; align-items: center; min-width: 0; }
    .lim input { flex: 1 1 0; width: 100%; min-width: 0; }
    .inf { width: 32px; height: 32px; border-radius: 8px; border: 1px solid #e6d8cb; background: #fffdfb; color: #7a6670; font-size: 15px; cursor: pointer; line-height: 1; }
    .inf.on { background: #4a0e27; border-color: #4a0e27; color: #e9b44c; font-weight: 700; }
    .pchecks { display: flex; gap: 16px; flex-wrap: wrap; }
    .chk { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #4a3a42; }
    .pfoot { display: flex; gap: 8px; justify-content: flex-end; border-top: 1px solid #f2e6da; padding-top: 12px; }
    @media (max-width: 560px) { .pgrid { grid-template-columns: 1fr; } }
  `],
})
export class AdminPlansPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly changed = output<void>();

  readonly plans = signal<AdminPlan[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly addOpen = signal(false);
  readonly limitFields: LimitField[] = ['workspaces', 'seats', 'platforms', 'ai_credits'];

  draft: Partial<AdminPlan> = { key: '', label_ar: '', label_en: '', price_egp: null };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.plans().subscribe({
      next: (p) => {
        this.plans.set(p);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.flash('adm.err_plans', true);
      },
    });
  }

  limitLabel(f: LimitField): string {
    const map: Record<LimitField, string> = {
      workspaces: 'adm.pl_workspaces',
      seats: 'adm.pl_seats',
      platforms: 'adm.pl_platforms',
      ai_credits: 'adm.pl_credits',
    };
    return map[f];
  }

  /** An empty limit means unlimited: the ∞ button clears it, and a number brings it back. */
  toggleUnlimited(p: AdminPlan, field: LimitField): void {
    const back: Record<LimitField, number> = { workspaces: 10, seats: 3, platforms: 5, ai_credits: 250 };
    p[field] = p[field] === null ? back[field] : null;
  }

  create(): void {
    this.busy.set(true);
    this.api.createPlan(this.draft).subscribe({
      next: () => {
        this.busy.set(false);
        this.addOpen.set(false);
        this.draft = { key: '', label_ar: '', label_en: '', price_egp: null };
        this.flash('adm.pl_created', false);
        this.load();
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.error?.message || this.i18n.t('adm.err_save'), true);
      },
    });
  }

  save(p: AdminPlan): void {
    this.busy.set(true);
    this.api.updatePlan(p.id, p).subscribe({
      next: () => {
        this.busy.set(false);
        this.flash('adm.pl_saved', false);
        this.load();
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.flash(err?.error?.error?.message || this.i18n.t('adm.err_save'), true);
      },
    });
  }

  remove(p: AdminPlan): void {
    this.busy.set(true);
    this.api.deletePlan(p.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.flash('adm.pl_deleted', false);
        this.load();
        this.changed.emit();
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
