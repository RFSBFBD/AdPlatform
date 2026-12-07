import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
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
  imports: [TPipe, CommonModule, FormsModule, PlanUsageComponent],
  template: `
    <section class="clients">
      <p class="hint">{{ 'clients.each_client_has_its_own' | t }}</p>

      <app-plan-usage section="limits"></app-plan-usage>

      @if (!isMember) {
      <form class="add" (ngSubmit)="create()">
        <input name="name" [(ngModel)]="newName" [placeholder]="'clients.client_name' | t" required maxlength="150" />
        <input name="currency" [(ngModel)]="newCurrency" [placeholder]="'clients.currency_e_g_egp' | t" maxlength="3" />
        <button type="submit" [disabled]="!newName.trim() || busy()">{{ 'clients.add_client' | t }}</button>
      </form>
      }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

      <h3>{{ 'clients.clients' | t }}</h3>
      @for (c of workspace.clients(); track c.id) {
        <div class="row">
          <strong>{{ c.name }}</strong>
          <span>{{ 'clients.ad_account_s' | t:{p0: (c.currency || ('clients.no_currency_set' | t)), p1: (c.account_count)} }}</span>
          @if (canManage) {
            <button type="button" (click)="makeLink(c.id)" [disabled]="busy()">{{ 'clients.create_report_link' | t }}</button>
            <button type="button" (click)="revokeLink(c.id)" [disabled]="busy()">{{ 'clients.revoke_link' | t }}</button>
            <button type="button" (click)="makeConnect(c.id)" [disabled]="busy()">{{ 'clients.create_connect_link' | t }}</button>
          }
          @if (!isMember) { <button type="button" (click)="remove(c.id)" [disabled]="busy()">{{ 'clients.delete' | t }}</button> }
        </div>
        @if (links()[c.id]; as url) {
          <p class="hint">{{ 'clients.read_only_report_link_shown' | t }} <code>{{ url }}</code></p>
        }
        @if (connects()[c.id]; as curl) {
          <p class="hint">{{ 'clients.client_connect_link_arabic_page' | t }} <code>{{ curl }}</code></p>
        }
      } @empty {
        <p class="hint">{{ 'clients.no_clients_yet_ad_accounts' | t }}</p>
      }

      <h3>{{ 'clients.ad_accounts' | t }}</h3>
      @for (a of accounts(); track a.id) {
        <div class="row">
          <strong>{{ a.account_name || a.provider }}</strong>
          <span>{{ a.provider }}</span>
          <select [ngModel]="a.client_id ?? ''" (ngModelChange)="assign(a, $event)" [name]="'acc' + a.id" [disabled]="busy()">
            <option value="">{{ 'clients.no_client' | t }}</option>
            @for (c of workspace.clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </div>
      } @empty {
        <p class="hint">{{ 'clients.no_connected_ad_accounts_yet' | t }}</p>
      }
    </section>
  `,
  styles: [`
    .clients { display: grid; gap: 12px; max-width: 760px; }
    .add { display: flex; gap: 8px; flex-wrap: wrap; }
    .row { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom:1px solid var(--border, var(--border-subtle)); flex-wrap: wrap; }
    .row span { flex: 1; opacity: .75; }
    .hint { opacity: .75; margin: 0; }
    .err { color:var(--danger); margin: 0; }
  `]
})
export class ClientsComponent implements OnInit {
  private readonly i18n = inject(I18nService);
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
      error: () => this.error.set(this.i18n.t('clients.could_not_load_ad_accounts')),
    });
  }

  private fail(e: any): void {
    this.error.set(e?.error?.message || this.i18n.t('clients.the_change_was_not_saved'));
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
