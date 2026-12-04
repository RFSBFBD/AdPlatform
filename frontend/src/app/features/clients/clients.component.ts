import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { PlanUsageComponent } from '../../shared/components/plan-usage/plan-usage.component';
import { BillingService } from '../../core/services/billing.service';
import { AuthService } from '../../core/services/auth.service';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';

interface AccountRow { id: number; provider: string; account_name: string | null; client_id: number | null; }

/** Client workspaces: create one per agency customer and decide which ad accounts belong to which. */
@Component({
  selector: 'app-clients',
  standalone: true,
  imports: [CommonModule, FormsModule, PlanUsageComponent],
  template: `
    <section class="clients">
      <p class="hint">Each client has its own ad accounts. Pick a client in the top bar and every page (dashboard, campaigns, Operations Research, sync) shows only that client.</p>

      <app-plan-usage section="limits"></app-plan-usage>

      @if (!isMember) {
      <form class="add" (ngSubmit)="create()">
        <input name="name" [(ngModel)]="newName" placeholder="Client name" required maxlength="150" />
        <input name="currency" [(ngModel)]="newCurrency" placeholder="Currency (e.g. EGP)" maxlength="3" />
        <button type="submit" [disabled]="!newName.trim() || busy()">Add client</button>
      </form>
      }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

      <h3>Clients</h3>
      @for (c of workspace.clients(); track c.id) {
        <div class="row">
          <strong>{{ c.name }}</strong>
          <span>{{ c.currency || 'no currency set' }} · {{ c.account_count }} ad account(s)</span>
          @if (canManage) {
            <button type="button" (click)="makeLink(c.id)" [disabled]="busy()">Create report link</button>
            <button type="button" (click)="revokeLink(c.id)" [disabled]="busy()">Revoke link</button>
            <button type="button" (click)="makeConnect(c.id)" [disabled]="busy()">Create connect link</button>
          }
          @if (!isMember) { <button type="button" (click)="remove(c.id)" [disabled]="busy()">Delete</button> }
        </div>
        @if (links()[c.id]; as url) {
          <p class="hint">Read-only report link (shown once, valid 90 days, a new link replaces the old one). The client also approves items here: <code>{{ url }}</code></p>
        }
        @if (connects()[c.id]; as curl) {
          <p class="hint">Client connect link (Arabic page, shown once, valid 7 days, a new link replaces the old one): <code>{{ curl }}</code></p>
        }
      } @empty {
        <p class="hint">No clients yet. Ad accounts you already connected stay visible under "All clients".</p>
      }

      <h3>Ad accounts</h3>
      @for (a of accounts(); track a.id) {
        <div class="row">
          <strong>{{ a.account_name || a.provider }}</strong>
          <span>{{ a.provider }}</span>
          <select [ngModel]="a.client_id ?? ''" (ngModelChange)="assign(a, $event)" [name]="'acc' + a.id" [disabled]="busy()">
            <option value="">No client</option>
            @for (c of workspace.clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </div>
      } @empty {
        <p class="hint">No connected ad accounts yet. Connect them under Integrations.</p>
      }
    </section>
  `,
  styles: [`
    .clients { display: grid; gap: 12px; max-width: 760px; }
    .add { display: flex; gap: 8px; flex-wrap: wrap; }
    .row { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--border, #e4e7ec); flex-wrap: wrap; }
    .row span { flex: 1; opacity: .75; }
    .hint { opacity: .75; margin: 0; }
    .err { color: #b42318; margin: 0; }
  `]
})
export class ClientsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly workspace = inject(ClientWorkspaceService);
  private readonly auth = inject(AuthService);
  /** Read live, not once at construction: the profile refresh can land after the page is created. */
  get isMember(): boolean { return this.auth.isTeamMember(); }
  /** Viewers and Analysts cannot create or revoke client links (the server answers 403), so the buttons are not shown. */
  get canManage(): boolean { return this.auth.hasPermission('manage-accounts'); }
  readonly connects = signal<Record<number, string>>({});
  readonly accounts = signal<AccountRow[]>([]);
  readonly busy = signal(false);
  readonly links = signal<Record<number, string>>({});
  readonly error = signal('');
  newName = '';
  newCurrency = '';

  ngOnInit(): void {
    this.workspace.load();
    this.loadAccounts();
  }

  private loadAccounts(): void {
    this.http.get<{ success: boolean; data: AccountRow[] }>('/api/v1/ad-accounts?client_id=all').subscribe({
      next: (res) => this.accounts.set(res?.data ?? []),
      error: () => this.error.set('Could not load ad accounts.'),
    });
  }

  private fail(e: any): void {
    this.error.set(e?.error?.message || 'The change was not saved.');
    this.busy.set(false);
  }

  create(): void {
    this.busy.set(true);
    this.error.set('');
    const body: Record<string, string> = { name: this.newName.trim() };
    if (this.newCurrency.trim()) { body['currency'] = this.newCurrency.trim(); }
    this.http.post('/api/v1/clients', body).subscribe({
      next: () => { this.newName = ''; this.newCurrency = ''; this.busy.set(false); this.workspace.load(); },
      error: (e) => this.fail(e),
    });
  }

  makeLink(id: number): void {
    this.busy.set(true);
    this.http.post<{ data: { path: string } }>(`/api/v1/clients/${id}/portal-link`, {}).subscribe({
      next: (res) => { this.links.update((m) => ({ ...m, [id]: window.location.origin + res.data.path })); this.busy.set(false); },
      error: (e) => this.fail(e),
    });
  }

  makeConnect(id: number): void {
    this.busy.set(true);
    this.http.post<{ data: { path: string } }>(`/api/v1/clients/${id}/connect-link`, {}).subscribe({
      next: (res) => { this.connects.update((m) => ({ ...m, [id]: window.location.origin + res.data.path })); this.busy.set(false); },
      error: (e) => this.fail(e),
    });
  }

  revokeLink(id: number): void {
    this.busy.set(true);
    this.http.delete(`/api/v1/clients/${id}/portal-link`).subscribe({
      next: () => { this.links.update((m) => { const n = { ...m }; delete n[id]; return n; }); this.busy.set(false); },
      error: (e) => this.fail(e),
    });
  }

  remove(id: number): void {
    this.busy.set(true);
    this.http.delete(`/api/v1/clients/${id}`).subscribe({
      next: () => {
        if (this.workspace.selectedId() === id) { this.workspace.select(null); return; }
        this.busy.set(false); this.workspace.load(); this.loadAccounts();
      },
      error: (e) => this.fail(e),
    });
  }

  /** Move one account to a client (or to none) by resending that client's full account list. */
  assign(a: AccountRow, value: string | number): void {
    const target = value === '' || value === null ? null : Number(value);
    const from = a.client_id;
    if (target === from) { return; }
    this.busy.set(true);
    this.error.set('');
    const idsFor = (cid: number, add: boolean) => {
      const ids = this.accounts().filter((x) => x.client_id === cid && x.id !== a.id).map((x) => x.id);
      return add ? [...ids, a.id] : ids;
    };
    const finish = () => { this.busy.set(false); this.workspace.load(); this.loadAccounts(); };
    if (target !== null) {
      this.http.post(`/api/v1/clients/${target}/accounts`, { account_ids: idsFor(target, true) }).subscribe({ next: finish, error: (e) => this.fail(e) });
    } else if (from !== null) {
      this.http.post(`/api/v1/clients/${from}/accounts`, { account_ids: idsFor(from, false) }).subscribe({ next: finish, error: (e) => this.fail(e) });
    }
  }
}
