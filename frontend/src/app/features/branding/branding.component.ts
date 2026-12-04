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
        <label>اسم الوكالة <input name="n" [(ngModel)]="name" maxlength="80" [disabled]="!canManage" /></label>
        <label>رابط الشعار (https) <input name="l" [(ngModel)]="logo" maxlength="500" dir="ltr" placeholder="https://..." [disabled]="!canManage" /></label>
        <label>اللون الأساسي <input name="c" type="color" [(ngModel)]="color" [disabled]="!canManage" /></label>
        <label class="chk"><input name="p" type="checkbox" [(ngModel)]="powered" [disabled]="!canManage" /> إظهار «Powered by Qarrarat» في صفحات العميل</label>
        @if (canManage) { <button type="submit" [disabled]="busy()">حفظ الهوية</button> }
      </form>
      @if (msg()) { <p role="status" data-test="msg">{{ msg() }}</p> }
      <div class="preview" [style.--brand]="color" data-test="preview">
        @if (logo.startsWith('https://')) { <img [src]="logo" alt="" /> }
        <strong>{{ name || 'اسم الوكالة' }}</strong>
      </div>
    </section>
  `,
  styles: [`
    .b { max-width: 640px; display: grid; gap: 12px; line-height: 1.8; }
    form { display: grid; gap: 10px; }
    label { display: grid; gap: 4px; }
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
  name = ''; logo = ''; color = '#1d4ed8'; powered = true;
  readonly busy = signal(false);
  readonly msg = signal('');
  get canManage(): boolean { return this.auth.hasPermission('manage-accounts'); }

  ngOnInit(): void {
    this.http.get<{ data: { display_name: string | null; logo_url: string | null; brand_color: string | null; show_powered_by: boolean } }>('/api/v1/agency-branding').subscribe({
      next: (r) => { this.name = r.data.display_name ?? ''; this.logo = r.data.logo_url ?? ''; this.color = r.data.brand_color ?? '#1d4ed8'; this.powered = r.data.show_powered_by; },
      error: () => this.msg.set('تعذر تحميل الهوية.'),
    });
  }

  save(): void {
    this.busy.set(true); this.msg.set('');
    this.http.put('/api/v1/agency-branding', { display_name: this.name || null, logo_url: this.logo || null, brand_color: this.color, show_powered_by: this.powered }).subscribe({
      next: () => { this.busy.set(false); this.msg.set('تم حفظ الهوية.'); },
      error: (e: any) => { this.busy.set(false); this.msg.set(e?.error?.message || 'لم يتم الحفظ. تأكد من أن رابط الشعار يبدأ بـ https.'); },
    });
  }
}
