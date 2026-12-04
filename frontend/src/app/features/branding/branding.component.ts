import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';

/** The agency's name, logo link and colour shown to its clients (portal, connect page, printed report). */
@Component({
  selector: 'app-branding',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="b" dir="rtl" lang="ar">
      <h2>هوية الوكالة</h2>
      <p class="muted">تظهر هذه الهوية لعملائك في رابط التقرير وصفحة ربط الحسابات والتقرير المطبوع. إن كان للعميل لون أو شعار خاص فهو الأولى.</p>
      <form (ngSubmit)="save()" [class.ro]="!canManage">
        <label>اسم الوكالة <input name="n" [ngModel]="name()" (ngModelChange)="name.set($event)" maxlength="80" [disabled]="!canManage" /></label>
        <label>رابط الشعار (https) <input name="l" [ngModel]="logo()" (ngModelChange)="logo.set($event)" maxlength="500" dir="ltr" placeholder="https://..." [disabled]="!canManage" /></label>
        <label>اللون الأساسي (مثال #0f766e)
          <span class="colorrow"><input name="c" type="color" [ngModel]="color()" (ngModelChange)="setColor($event)" [disabled]="!canManage" /><input name="hex" dir="ltr" maxlength="7" [ngModel]="color()" (ngModelChange)="setColor($event)" [disabled]="!canManage" data-test="hex" /></span></label>
        <label class="chk"><input name="p" type="checkbox" [ngModel]="powered()" (ngModelChange)="powered.set($event)" [disabled]="!canManage || !canHide()" data-test="powered-toggle" /> إظهار «Powered by Qarrarat» في صفحات العميل</label>
        @if (!canHide()) { <p class="muted" data-test="powered-locked">هذا السطر يظهر دائماً في باقتك الحالية. إخفاؤه متاح في باقات Agency وPro وEnterprise.</p> }
        @if (canManage) { <button type="submit" [disabled]="busy()">حفظ الهوية</button> }
      </form>
      @if (msg()) { <p role="status" data-test="msg">{{ msg() }}</p> }
      <div class="preview" [style.--brand]="color() || '#1d4ed8'" data-test="preview">
        @if (logo().startsWith('https://')) { <img [src]="logo()" alt="" /> }
        <strong>{{ name() || 'اسم الوكالة' }}</strong>
      </div>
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
    .preview { border-bottom: 4px solid var(--brand); padding: 10px 0; display: flex; gap: 12px; align-items: center; }
    .preview strong { color: var(--brand); }
    .preview img { max-height: 48px; max-width: 140px; }
  `]
})
export class BrandingComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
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
      error: () => this.msg.set('تعذر تحميل الهوية.'),
    });
  }

  setColor(v: string): void { this.color.set((v ?? '').trim()); }

  save(): void {
    this.busy.set(true); this.msg.set('');
    this.http.put('/api/v1/agency-branding', { display_name: this.name() || null, logo_url: this.logo() || null, brand_color: /^#[0-9a-fA-F]{6}$/.test(this.color()) ? this.color() : null, show_powered_by: this.powered() }).subscribe({
      next: () => { this.busy.set(false); this.msg.set('تم حفظ الهوية.'); },
      error: (e: any) => { this.busy.set(false); this.msg.set(e?.error?.message || 'لم يتم الحفظ. تأكد من أن رابط الشعار يبدأ بـ https.'); },
    });
  }
}
