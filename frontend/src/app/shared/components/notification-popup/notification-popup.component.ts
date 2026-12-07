import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { NotificationsService } from '../../../core/services/notifications.service';
import { TPipe } from '../../../core/i18n/t.pipe';

const KEY = 'qarrarat_notif_popup_seen';

/** Small card shown when the platform is first opened in a browser session: a link to the notifications page. */
@Component({
  selector: 'app-notification-popup',
  standalone: true,
  imports: [RouterModule, TPipe],
  template: `
    @if (open()) {
      <aside class="pop" role="dialog" [attr.aria-label]="'notif.title' | t" data-test="notif-popup">
        <button type="button" class="x" (click)="close()" [attr.aria-label]="'popup.close' | t">×</button>
        <a routerLink="/notifications" (click)="close()">{{ 'notif.go' | t }}</a>
        @if (svc.loaded()) {
          <p>{{ svc.unread() > 0 ? ('popup.unread' | t:{p0: svc.unread()}) : ('popup.none' | t) }}</p>
        }
      </aside>
    }
  `,
  styles: [`
    .pop { position: fixed; bottom: 20px; inset-inline-end: 20px; z-index: 50; background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding-block: 14px 12px; padding-inline: 34px 18px; box-shadow: 0 8px 24px rgba(16,24,40,.18); min-width: 220px; }
    .pop a { font-weight: 600; color: #1d4ed8; text-decoration: none; display: block; }
    .pop p { margin: 4px 0 0; font-size: 13px; opacity: .75; }
    .x { position: absolute; top: 4px; inset-inline-start: 8px; border: 0; background: none; font-size: 20px; cursor: pointer; line-height: 1; }
    @media (max-width: 640px) {
      .pop { inset-inline: 12px; bottom: 12px; min-width: 0; padding-block: 16px 14px; padding-inline: 38px 16px; }
      .pop a { font-size: 15px; }
    }
  `]
})
export class NotificationPopupComponent implements OnInit {
  readonly svc = inject(NotificationsService);
  readonly open = signal(false);

  private timer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.svc.load();
    try {
      if (!sessionStorage.getItem(KEY)) { this.open.set(true); }
    } catch { this.open.set(true); }
    // A card that stays put sits on top of the page content, so it clears itself.
    if (this.open()) this.timer = setTimeout(() => this.close(), 6000);
  }

  close(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.open.set(false);
    try { sessionStorage.setItem(KEY, '1'); } catch { /* storage blocked: popup may show again on reload */ }
  }
}
