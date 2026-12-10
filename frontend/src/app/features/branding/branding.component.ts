import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';

/** The agency's name, logo link and colour shown to its clients (portal, connect page, printed report). */
@Component({
  selector: 'app-branding',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  template: `
    <section class="b">
      <h2>{{ 'branding.title' | t }}</h2>
      <p class="muted">{{ 'branding.intro' | t }}</p>
      <form (ngSubmit)="save()" [class.ro]="!canManage">
        <label>{{ 'branding.agency_name' | t }} <input name="n" [ngModel]="name()" (ngModelChange)="name.set($event)" maxlength="80" [disabled]="!canManage" /></label>
        <label>{{ 'branding.logo_url' | t }} <input name="l" [ngModel]="logo()" (ngModelChange)="logo.set($event)" maxlength="500" dir="ltr" placeholder="https://..." [disabled]="!canManage" /></label>
        <label>{{ 'branding.primary_color' | t }}
          <span class="colorrow"><input name="c" type="color" [ngModel]="color()" (ngModelChange)="setColor($event)" [disabled]="!canManage" /><input name="hex" dir="ltr" maxlength="7" [ngModel]="color()" (ngModelChange)="setColor($event)" [disabled]="!canManage" data-test="hex" /></span></label>
        <label class="chk"><input name="p" type="checkbox" [ngModel]="powered()" (ngModelChange)="powered.set($event)" [disabled]="!canManage || !canHide()" data-test="powered-toggle" /> {{ 'branding.show_powered' | t }}</label>
        @if (!canHide()) { <p class="muted" data-test="powered-locked">{{ 'branding.powered_locked' | t }}</p> }
        @if (canManage) { <button type="submit" [disabled]="busy()">{{ 'branding.save' | t }}</button> }
      </form>
      @if (msg()) { <p role="status" data-test="msg">{{ msg() }}</p> }
      @if (name().trim() || logo().startsWith('https://')) {
        <p class="muted preview-label">{{ 'branding.preview_label' | t }}</p>
        <div class="preview" [style.--brand]="color() || '#1d4ed8'" data-test="preview">
          @if (logo().startsWith('https://')) { <img [src]="logo()" alt="" /> }
          <strong>{{ name() || ('branding.agency_name' | t) }}</strong>
        </div>
      }
    </section>
  `,
  styles: [`
    .b { max-width: 640px; display: grid; gap: 12px; line-height: 1.8; }
    form { display: grid; gap: 10px; }
    label { display: grid; gap: 4px; }
    .colorrow { display: flex; gap: 8px; align-items: center; }
    .colorrow input[type=color] { width: 56px; height: 40px; padding: 2px; }
    .chk { display: flex; gap: 8px; align-items: center; }
    .muted { opacity: .7; margin: 0; }
    button[type=submit] { justify-self: start; background: var(--primary, #4a0e27); border: 1px solid var(--primary, #4a0e27); color: #fff; padding: .6rem 1.2rem; border-radius: var(--radius-md, 12px); font-weight: 700; font-size: .9375rem; }
    button[type=submit]:hover:not(:disabled) { background: var(--primary-hover, #3a0b1f); }
    button[type=submit]:disabled { opacity: .5; cursor: not-allowed; }
    .preview-label { margin: 0; }
    .preview { border-bottom: 4px solid var(--brand); padding: 10px 0; display: flex; gap: 12px; align-items: center; }
    .preview strong { color: var(--brand); }
    .preview img { max-height: 48px; max-width: 140px; }
  `]
})
export class BrandingComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  readonly name = signal('');
  readonly logo = signal('');
  readonly color = signal('#1d4ed8');
  readonly powered = signal(true);
  readonly canHide = signal(true);
  readonly busy = signal(false);
  readonly msg = signal('');
  get canManage(): boolean { return this.auth.hasPermission('manage-accounts'); }

  ngOnInit(): void {
    this.http.get<{ data: { display_name: string | null; logo_url: string | null; brand_color: string | null; show_powered_by: boolean; can_hide_powered_by?: boolean } }>('/api/v1/agency-branding').subscribe({
      next: (r) => { this.name.set(r.data.display_name ?? ''); this.logo.set(r.data.logo_url ?? ''); this.color.set(r.data.brand_color ?? '#1d4ed8'); this.powered.set(r.data.show_powered_by); this.canHide.set(r.data.can_hide_powered_by !== false); },
      error: () => this.msg.set(this.i18n.t('branding.load_failed')),
    });
  }

  setColor(v: string): void { this.color.set((v ?? '').trim()); }

  save(): void {
    this.busy.set(true); this.msg.set('');
    this.http.put('/api/v1/agency-branding', { display_name: this.name() || null, logo_url: this.logo() || null, brand_color: /^#[0-9a-fA-F]{6}$/.test(this.color()) ? this.color() : null, show_powered_by: this.powered() }).subscribe({
      next: () => { this.busy.set(false); this.msg.set(this.i18n.t('branding.saved')); },
      error: (e: any) => { this.busy.set(false); this.msg.set(e?.error?.message || this.i18n.t('branding.save_failed')); },
    });
  }
}
