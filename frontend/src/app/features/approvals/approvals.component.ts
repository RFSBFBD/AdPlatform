import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';

interface Ev { action: string; actor_type: string; actor: string | null; note: string | null; at: string; }
interface Appr { id: number; client_id: number; title: string; body: string | null; status: string; last_note: string | null; events: Ev[]; }

const STATUS: Record<string, string> = {
  draft: 'Draft', pending_internal: 'Waiting for a manager', pending_client: 'Waiting for the client', approved: 'Approved by the client',
};
const ACTION: Record<string, string> = {
  created: 'Created', edited: 'Edited', submitted: 'Sent to a manager', internal_approved: 'Manager approved', internal_rejected: 'Manager sent back',
  client_approved: 'Client approved', client_changes_requested: 'Client asked for changes',
};

/** Two-step approvals: propose, manager approves, then the client approves from their portal link. Nothing is published from here. */
@Component({
  selector: 'app-approvals',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="ap">
      <p class="hint">Propose an item for a client. A manager approves it first, then it shows up in the client's report link where the client approves it or asks for changes. Every step is recorded.</p>
      @if (canPropose) {
        <form class="add" (ngSubmit)="create()">
          <select name="client" [(ngModel)]="clientId" required>
            <option [ngValue]="null">Choose client</option>
            @for (c of workspace.clients(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
          </select>
          <input name="title" [(ngModel)]="title" placeholder="Title" maxlength="200" required />
          <textarea name="body" [(ngModel)]="body" rows="2" placeholder="Details (copy, budget, dates)"></textarea>
          <button type="submit" [disabled]="busy() || !clientId || !title.trim()">Add draft</button>
        </form>
      }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      @for (a of items(); track a.id) {
        <article class="card" data-test="approval">
          <header><strong>{{ a.title }}</strong><span class="st">{{ label(a.status) }}</span></header>
          <p class="hint">{{ clientName(a.client_id) }}</p>
          @if (a.body) { <p class="b">{{ a.body }}</p> }
          @if (a.last_note && a.status === 'draft') { <p class="note">Sent back: {{ a.last_note }}</p> }
          <div class="acts">
            @if (a.status === 'draft' && canPropose) { <button type="button" (click)="act(a, 'submit')" [disabled]="busy()">Send to a manager</button> }
            @if (a.status === 'pending_internal' && canManage) {
              <button type="button" (click)="act(a, 'internal-approve')" [disabled]="busy()">Approve and send to client</button>
              <input [name]="'r' + a.id" [(ngModel)]="reasons[a.id]" placeholder="Reason to send back" />
              <button type="button" (click)="reject(a)" [disabled]="busy() || !(reasons[a.id] || '').trim()">Send back</button>
            }
          </div>
          <details><summary>History ({{ a.events.length }})</summary>
            <ul>@for (e of a.events; track $index) { <li>{{ action(e.action) }} by {{ e.actor }} on {{ e.at.slice(0, 16).replace('T', ' ') }}@if (e.note) { : {{ e.note }} }</li> }</ul>
          </details>
        </article>
      } @empty { <p class="hint">No items yet.</p> }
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
    .err { color: #b42318; margin: 0; }
  `]
})
export class ApprovalsComponent implements OnInit {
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
      error: () => this.error.set('Could not load approvals.'),
    });
  }

  private done = { next: () => { this.busy.set(false); this.load(); }, error: (e: any) => { this.busy.set(false); this.error.set(e?.error?.message || 'The change was not saved.'); } };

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
