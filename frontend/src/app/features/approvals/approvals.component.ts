import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService, lazyLabels } from '../../core/i18n/i18n.service';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';
import { RouterModule } from '@angular/router';

interface Ev { action: string; actor_type: string; actor: string | null; note: string | null; at: string; }
interface Appr { id: number; client_id: number; title: string; body: string | null; status: string; last_note: string | null; events: Ev[]; }

const STATUS: Record<string, string> = lazyLabels({
  draft: 'approvals.s_draft', pending_internal: 'approvals.s_pending_internal', pending_client: 'approvals.s_pending_client', approved: 'approvals.s_approved',
});
const ACTION: Record<string, string> = lazyLabels({
  created: 'approvals.a_created', edited: 'approvals.a_edited', submitted: 'approvals.a_submitted', internal_approved: 'approvals.a_internal_approved', internal_rejected: 'approvals.a_internal_rejected',
  client_approved: 'approvals.a_client_approved', client_changes_requested: 'approvals.a_client_changes_requested',
});

/** Two-step approvals: propose, manager approves, then the client approves from their portal link. Nothing is published from here. */
@Component({
  selector: 'app-approvals',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, RouterModule],
  template: `
    <section class="ap">
      <p class="hint">{{ 'approvals.propose_an_item_for_a' | t }}</p>
      @if (canPropose && workspace.clients().length === 0) {
        <p class="hint" data-test="no-clients">
          {{ 'approvals.no_clients_yet' | t }}
          <a routerLink="/clients">{{ 'approvals.add_a_client_first' | t }}</a>
        </p>
      }
      @if (canPropose) {
        <form class="add" (ngSubmit)="create()">
          <select name="client" [(ngModel)]="clientId" required>
            <option [ngValue]="null">{{ 'approvals.choose_client' | t }}</option>
            @for (c of workspace.clients(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
          </select>
          <input name="title" [(ngModel)]="title" [placeholder]="'approvals.title' | t" maxlength="200" required />
          <textarea name="body" [(ngModel)]="body" rows="2" [placeholder]="'approvals.details_copy_budget_dates' | t"></textarea>
          <button type="submit" [disabled]="busy() || !clientId || !title.trim()">{{ 'approvals.add_draft' | t }}</button>
          @if (!clientId || !title.trim()) {
            <p class="hint" data-test="add-draft-hint">{{ 'approvals.add_draft_needs' | t }}</p>
          }
        </form>
      }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      @for (a of items(); track a.id) {
        <article class="card" data-test="approval">
          <header><strong>{{ a.title }}</strong><span class="st">{{ label(a.status) }}</span></header>
          <p class="hint">{{ clientName(a.client_id) }}</p>
          @if (a.body) { <p class="b">{{ a.body }}</p> }
          @if (a.last_note && a.status === 'draft') { <p class="note">{{ 'approvals.sent_back' | t:{p0: (a.last_note)} }}</p> }
          <div class="acts">
            @if (a.status === 'draft' && canPropose) { <button type="button" (click)="act(a, 'submit')" [disabled]="busy()">{{ 'approvals.send_to_a_manager' | t }}</button> }
            @if (a.status === 'pending_internal' && canManage) {
              <button type="button" (click)="act(a, 'internal-approve')" [disabled]="busy()">{{ 'approvals.approve_and_send_to_client' | t }}</button>
              <input [name]="'r' + a.id" [(ngModel)]="reasons[a.id]" [placeholder]="'approvals.reason_to_send_back' | t" />
              <button type="button" (click)="reject(a)" [disabled]="busy() || !(reasons[a.id] || '').trim()">{{ 'approvals.send_back' | t }}</button>
            }
          </div>
          <details><summary>{{ 'approvals.history' | t:{p0: (a.events.length)} }}</summary>
            <ul>@for (e of a.events; track $index) { <li>{{ 'approvals.by_on' | t:{p0: (action(e.action)), p1: (e.actor), p2: (e.at.slice(0, 16).replace('T', ' '))} }}@if (e.note) { : {{ e.note }} }</li> }</ul>
          </details>
        </article>
      } @empty {
        @if (clientId) { <p class="hint" data-test="no-drafts">{{ 'approvals.no_drafts_for_client' | t }}</p> }
      }
    </section>
  `,
  styles: [`
    .ap { display: grid; gap: 12px; max-width: 760px; }
    .add { display: grid; gap: 8px; }
    .card { border: 1px solid var(--border, #e4e7ec); border-radius: 10px; padding: 12px; display: grid; gap: 6px; }
    .card header { display: flex; justify-content: space-between; gap: 8px; }
    .st { font-size: 13px; opacity: .8; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .b { margin: 0; white-space: pre-wrap; }
    .note { margin: 0; color: #b54708; }
    .hint { opacity: .75; margin: 0; }
    .hint a { color: var(--primary, #4a0e27); font-weight: 700; text-decoration: underline; }
    .err { color: #b42318; margin: 0; }
  `]
})
export class ApprovalsComponent implements OnInit {
  private readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(ClientWorkspaceService);
  readonly canPropose = this.auth.hasPermission('export-reports');
  readonly canManage = this.auth.hasPermission('manage-accounts');
  readonly items = signal<Appr[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  clientId: number | null = null;
  title = '';
  body = '';
  reasons: Record<number, string> = {};

  ngOnInit(): void { this.workspace.load(); this.load(); }

  label(s: string): string { return STATUS[s] ?? s; }
  action(s: string): string { return ACTION[s] ?? s; }
  clientName(id: number): string { return this.workspace.clients().find((c) => c.id === id)?.name ?? ''; }

  load(): void {
    this.http.get<{ data: Appr[] }>('/api/v1/approvals?client_id=').subscribe({
      next: (r) => this.items.set(r.data ?? []),
      error: () => this.error.set(this.i18n.t('approvals.could_not_load_approvals')),
    });
  }

  private done = { next: () => { this.busy.set(false); this.load(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || this.i18n.t('approvals.the_change_was_not_saved')); } };

  create(): void {
    this.busy.set(true); this.error.set('');
    this.http.post('/api/v1/approvals', { client_id: this.clientId, title: this.title.trim(), body: this.body.trim() || null }).subscribe({
      ...this.done, next: () => { this.title = ''; this.body = ''; this.busy.set(false); this.load(); },
    });
  }

  act(a: Appr, step: string): void {
    this.busy.set(true); this.error.set('');
    this.http.post(`/api/v1/approvals/${a.id}/${step}`, {}).subscribe(this.done);
  }

  reject(a: Appr): void {
    this.busy.set(true); this.error.set('');
    this.http.post(`/api/v1/approvals/${a.id}/internal-reject`, { note: (this.reasons[a.id] || '').trim() }).subscribe(this.done);
  }
}
