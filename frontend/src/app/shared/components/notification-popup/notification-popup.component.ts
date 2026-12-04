import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NotificationsService } from '../../../core/services/notifications.service';

const KEY = 'qarrarat_notif_popup_seen';

/** Small card shown when the platform is first opened in a browser session: a link to the notifications page. */
@Component({
  selector: 'app-notification-popup',
  standalone: true,
  imports: [RouterModule],
  template: `
    @if (open()) {
      <aside class="pop" dir="rtl" lang="ar" role="dialog" aria-label="الإشعارات" data-test="notif-popup">
        <button type="button" class="x" (click)="close()" aria-label="إغلاق">×</button>
        <a routerLink="/notifications" (click)="close()">الانتقال إلى الإشعارات</a>
        @if (svc.loaded()) {
          <p>{{ svc.unread() > 0 ? 'لديك ' + svc.unread() + ' تنبيهات جديدة' : 'لا توجد تنبيهات جديدة' }}</p>
        }
      </aside>
    }
  `,
  styles: [`
    .pop { position: fixed; bottom: 20px; right: 20px; z-index: 50; background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding: 14px 18px 12px 34px; box-shadow: 0 8px 24px rgba(16,24,40,.18); min-width: 220px; }
    .pop a { font-weight: 600; color: #1d4ed8; text-decoration: none; display: block; }
    .pop p { margin: 4px 0 0; font-size: 13px; opacity: .75; }
    .x { position: absolute; top: 4px; left: 8px; border: 0; background: none; font-size: 20px; cursor: pointer; line-height: 1; }
  `]
})
export class NotificationPopupComponent implements OnInit {
  readonly svc = inject(NotificationsService);
  readonly open = signal(false);

  ngOnInit(): void {
    this.svc.load();
    try {
      if (!sessionStorage.getItem(KEY)) { this.open.set(true); }
    } catch { this.open.set(true); }
  }

  close(): void {
    this.open.set(false);
    try { sessionStorage.setItem(KEY, '1'); } catch { /* storage blocked: popup may show again on reload */ }
  }
}
