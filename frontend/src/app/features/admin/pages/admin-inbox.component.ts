import { Component, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, InboxItem } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';

/** The inbox: feature suggestions, password-reset requests and mail transport notices sent from the site. */
@Component({
  selector: 'app-admin-inbox',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <div class="stack">
      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.in_title' | t }}</h3>
          <div class="side">
            @if (newCount() > 0) { <span class="pill warn">{{ 'adm.in_new' | t: { n: newCount() } }}</span> }
            <div class="chiprow">
              @for (f of filters; track f.key) {
                <button type="button" class="chip" [class.on]="filter() === f.key" (click)="setFilter(f.key)">
                  {{ f.labelKey | t }}
                </button>
              }
            </div>
          </div>
        </div>

        @if (msg()) { <div class="msg" [class.bad]="bad()">{{ msg() }}</div> }

        @if (loading()) {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        } @else if (items().length) {
          <div class="list">
            @for (it of items(); track it.id) {
              <article class="item" [class.is-new]="it.status === 'new'">
                <header class="ihead">
                  <div class="itags">
                    <em class="pill" [class.info]="it.type === 'feature_suggestion'" [class.gold]="it.type === 'mail_transport'" [class.warn]="it.type === 'password_reset_request'">
                      {{ typeLabel(it.type) | t }}
                    </em>
                    <em class="pill" [class.warn]="it.status === 'new'" [class.ok]="it.status === 'read'" [class.none]="it.status === 'archived'">
                      {{ statusLabel(it.status) | t }}
                    </em>
                  </div>
                  <span class="small muted num ltr">{{ it.created_at | date: 'd MMM y, HH:mm' }}</span>
                </header>
                <p class="imsg">{{ it.message }}</p>
                <footer class="ifoot">
                  <span class="small muted">
                    <b>{{ it.name || ('adm.in_anonymous' | t) }}</b>
                    @if (it.email) { · <span class="ltr">{{ it.email }}</span> }
                  </span>
                  <span class="iacts">
                    @if (it.status === 'new') {
                      <button type="button" class="btn sm" (click)="mark(it, 'read')">{{ 'adm.in_mark_read' | t }}</button>
                    }
                    @if (it.status !== 'archived') {
                      <button type="button" class="btn sm" (click)="mark(it, 'archived')">{{ 'adm.in_archive' | t }}</button>
                    }
                    @if (it.status === 'archived') {
                      <button type="button" class="btn sm" (click)="mark(it, 'new')">{{ 'adm.in_restore' | t }}</button>
                    }
                  </span>
                </footer>
              </article>
            }
          </div>
        } @else {
          <div class="empty">{{ 'adm.in_empty' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .list { display: grid; gap: 10px; }
    .item { display: grid; gap: 8px; padding: 14px 16px; border: 1px solid #f2e6da; border-radius: 14px; background: #fffdfb; }
    .item.is-new { border-color: #f0d6a8; background: #fffaf2; }
    .ihead { display: flex; justify-content: space-between; gap: 10px; align-items: center; flex-wrap: wrap; }
    .itags { display: flex; gap: 6px; flex-wrap: wrap; }
    .imsg { margin: 0; font-size: 13.5px; line-height: 1.75; white-space: pre-wrap; color: #2a1620; }
    .ifoot { display: flex; justify-content: space-between; gap: 10px; align-items: center; flex-wrap: wrap; }
    .iacts { display: flex; gap: 6px; }
  `],
})
export class AdminInboxPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly changed = output<void>();

  readonly items = signal<InboxItem[]>([]);
  readonly newCount = signal(0);
  readonly loading = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly filter = signal('');
  readonly filters = [
    { key: '', labelKey: 'adm.in_all' },
    { key: 'new', labelKey: 'adm.in_filter_new' },
    { key: 'read', labelKey: 'adm.in_filter_read' },
    { key: 'archived', labelKey: 'adm.in_filter_archived' },
  ];

  ngOnInit(): void {
    this.load();
  }

  setFilter(key: string): void {
    this.filter.set(key);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.inbox(this.filter()).subscribe({
      next: (r) => {
        this.items.set(r.data);
        this.newCount.set(r.new_count);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.msg.set(this.i18n.t('adm.err_inbox'));
        this.bad.set(true);
      },
    });
  }

  mark(it: InboxItem, status: string): void {
    this.msg.set('');
    this.api.markInbox(it.id, status).subscribe({
      next: () => {
        this.load();
        this.changed.emit();
      },
      error: () => {
        this.msg.set(this.i18n.t('adm.err_save'));
        this.bad.set(true);
      },
    });
  }

  typeLabel(type: InboxItem['type']): string {
    const map: Record<string, string> = {
      feature_suggestion: 'adm.in_type_feature',
      password_reset_request: 'adm.in_type_reset',
      mail_transport: 'adm.in_type_mail',
    };
    return map[type] ?? type;
  }

  statusLabel(status: string): string {
    const map: Record<string, string> = { new: 'adm.in_status_new', read: 'adm.in_status_read', archived: 'adm.in_status_archived' };
    return map[status] ?? status;
  }
}
