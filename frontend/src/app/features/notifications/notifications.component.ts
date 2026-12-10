import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { TPipe } from '../../core/i18n/t.pipe';

/** Latest budget alerts, newest first. */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, RouterModule, TPipe],
  template: `
    <section class="n">
      <h2>{{ 'notif.title' | t }}</h2>
      <p class="muted">{{ 'notif.intro' | t }} <a routerLink="/reports">{{ 'notif.open_reports' | t }}</a></p>
      @if (canManage) { <button type="button" (click)="check()" [disabled]="busy()">{{ 'notif.check_now' | t }}</button> }
      @for (n of svc.notices(); track n.id) {
        <div class="al" data-test="notice">
          <span>{{ n.client }}: {{ 'notif.report_ready' | t:{p0: (n.frequency === 'monthly' ? ('notif.freq_monthly' | t) : ('notif.freq_weekly' | t))} }} <a [routerLink]="['/reports']" [queryParams]="{ client: n.client_id, days: n.days }" (click)="svc.markSeen(n)">{{ 'notif.open_report' | t }}</a></span>
          <button type="button" (click)="svc.markSeen(n)">{{ 'notif.mark_read' | t }}</button>
        </div>
      }
      @for (a of svc.alerts(); track a.id) {
        <div class="al" [class.read]="a.read" data-test="alert">
          <span>{{ a.client }}: {{ a.kind === 'cap' ? ('notif.cap_reached' | t) : ('notif.over_threshold' | t) }} ({{ a.period }}): <bdi dir="ltr">{{ fmt(a.spend) }} / {{ fmt(a.cap) }} {{ a.currency }}</bdi></span>
          @if (!a.read) { <button type="button" (click)="svc.markRead(a)">{{ 'notif.mark_read' | t }}</button> }
        </div>
      }
      @if (svc.loaded() && svc.alerts().length === 0 && svc.notices().length === 0) {
        <div class="empty-block">
          <p class="muted" data-test="empty">{{ 'notif.empty' | t }}</p>
          <p class="empty-hint">{{ 'notif.empty_hint' | t }}</p>
        </div>
      }
    </section>
  `,
  styles: [`
    .n { max-width: 760px; display: grid; gap: 10px; line-height: 1.8; }
    .al { display: flex; justify-content: space-between; gap: 8px; padding: 8px 0; border-bottom: 1px solid #e4e7ec; }
    .al.read { opacity: .55; }
    .muted { opacity: .7; margin: 0; }
    /* The links here carry the only way forward, so they have to look like links. */
    .n a { color: var(--primary, #4a0e27); font-weight: 700; text-decoration: underline; }
    .n > button { justify-self: start; background: var(--primary, #4a0e27); border: 1px solid var(--primary, #4a0e27); color: #fff; padding: .5rem 1rem; border-radius: var(--radius-md, 12px); font: inherit; font-weight: 700; cursor: pointer; }
    .n > button:disabled { opacity: .5; cursor: not-allowed; }
    .al button { background: transparent; border: 1px solid var(--border-strong, #cbd5e1); color: inherit; padding: .2rem .6rem; border-radius: 8px; font: inherit; cursor: pointer; }
    .empty-hint { opacity: .8; margin: 0; }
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
