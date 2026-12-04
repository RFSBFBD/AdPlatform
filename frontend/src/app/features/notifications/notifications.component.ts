import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationsService } from '../../core/services/notifications.service';

/** Latest budget alerts, newest first. */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <section class="n" dir="rtl" lang="ar">
      <h2>الإشعارات</h2>
      <p class="muted">آخر التنبيهات. تظهر هنا داخل المنصة فقط ولا يتم إرسالها إلى أي مكان آخر. <a routerLink="/reports">فتح التقارير وضبط سقف الميزانية</a></p>
      @if (canManage) { <button type="button" (click)="check()" [disabled]="busy()">افحص الآن</button> }
      @for (n of svc.notices(); track n.id) {
        <div class="al" data-test="notice">
          <span>{{ n.client }}: التقرير {{ n.frequency === 'monthly' ? 'الشهري' : 'الأسبوعي' }} جاهز. <a [routerLink]="['/reports']" [queryParams]="{ client: n.client_id, days: n.days }" (click)="svc.markSeen(n)">فتح التقرير</a></span>
          <button type="button" (click)="svc.markSeen(n)">تمت القراءة</button>
        </div>
      }
      @for (a of svc.alerts(); track a.id) {
        <div class="al" [class.read]="a.read" data-test="alert">
          <span>{{ a.client }}: {{ a.kind === 'cap' ? 'وصل الصرف إلى سقف الميزانية' : 'تجاوز الصرف حد التنبيه' }} ({{ a.period }}): <bdi dir="ltr">{{ fmt(a.spend) }} / {{ fmt(a.cap) }} {{ a.currency }}</bdi></span>
          @if (!a.read) { <button type="button" (click)="svc.markRead(a)">تمت القراءة</button> }
        </div>
      }
      @if (svc.loaded() && svc.alerts().length === 0 && svc.notices().length === 0) { <p class="muted" data-test="empty">لا توجد تنبيهات.</p> }
    </section>
  `,
  styles: [`
    .n { max-width: 760px; display: grid; gap: 10px; line-height: 1.8; }
    .al { display: flex; justify-content: space-between; gap: 8px; padding: 8px 0; border-bottom: 1px solid #e4e7ec; }
    .al.read { opacity: .55; }
    .muted { opacity: .7; margin: 0; }
  `]
})
export class NotificationsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  readonly svc = inject(NotificationsService);
  readonly busy = signal(false);
  get canManage(): boolean { return this.auth.hasPermission('manage-accounts'); }

  ngOnInit(): void { this.svc.load(); }
  fmt(v: number): string { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  check(): void {
    this.busy.set(true);
    this.http.post('/api/v1/alerts/evaluate', {}).subscribe({ next: () => { this.busy.set(false); this.svc.load(); }, error: () => this.busy.set(false) });
  }
}
