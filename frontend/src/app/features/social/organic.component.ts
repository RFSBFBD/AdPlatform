import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { TPipe } from '../../core/i18n/t.pipe';

interface Provider { key: string; label: string; capabilities: { publish: boolean; metrics: boolean; notes?: string }; connected_accounts: number; configured: boolean; }
interface Account { id: number; provider: string; account_type: string | null; name: string; handle: string | null; status: string; ai_comment_mode: string; }

/** The organic path, kept visibly apart from paid ads: pages you post to, and who answers their comments. */
@Component({
  selector: 'app-organic-publishing',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, RouterLink],
  template: `
    <section class="or">
      <h1>{{ 'soc.title' | t }}</h1>
      <p class="hint">{{ 'soc.lead' | t }}</p>
      <p class="links">
        <a routerLink="/social/comments">{{ 'soc.inbox_title' | t }}</a>
        <a routerLink="/social/analytics">{{ 'soc.analytics_link' | t }}</a>
      </p>

      @if (error()) { <p class="err" role="alert">{{ error() | t }}</p> }

      <h2>{{ 'soc.accounts' | t }}</h2>
      @if (accounts().length === 0) {
        <p class="empty">{{ 'soc.empty' | t }}</p>
      } @else {
        <ul class="list">
          @for (a of accounts(); track a.id) {
            <li class="row">
              <div class="who">
                <strong>{{ a.name }}</strong>
                <span class="prov">
                  {{ a.provider }} · {{ a.account_type === 'instagram_business' ? ('soc.ig' | t) : ('soc.fb_page' | t) }}
                </span>
                @if (a.handle) { <span class="handle" dir="ltr">{{ a.handle }}</span> }
              </div>
              <label class="ai">
                <span>{{ 'soc.ai_label' | t }}</span>
                <select [ngModel]="a.ai_comment_mode" (ngModelChange)="setMode(a, $event)" [disabled]="busy() === a.id">
                  <option value="off">{{ 'soc.ai_off' | t }}</option>
                  <option value="suggest">{{ 'soc.ai_suggest' | t }}</option>
                  <option value="auto">{{ 'soc.ai_auto' | t }}</option>
                </select>
              </label>
            </li>
          }
        </ul>
      }

      <h2>{{ 'soc.providers' | t }}</h2>
      <ul class="list">
        @for (p of providers(); track p.key) {
          <li class="row">
            <div class="who">
              <strong>{{ p.label }}</strong>
              @if (p.capabilities.notes) { <span class="note">{{ p.capabilities.notes }}</span> }
            </div>
            <span class="state" [class.ok]="p.connected_accounts > 0">
              {{ p.connected_accounts > 0 ? ('soc.accounts' | t) + ' (' + p.connected_accounts + ')' : '—' }}
            </span>
          </li>
        }
      </ul>
      <p class="hint">{{ 'soc.connect_hint' | t }}</p>
    </section>
  `,
  styles: [`
    .or { max-width: 900px; margin: 0 auto; padding: 24px 16px; }
    h1 { font-size: 1.4rem; margin: 0 0 8px; }
    h2 { font-size: 1.05rem; margin: 22px 0 10px; }
    .hint { color: #5b5b5b; font-size: .9rem; }
    .links { display: flex; gap: 16px; flex-wrap: wrap; }
    .links a { color: #4a0e27; font-size: .9rem; text-decoration: none; border-bottom: 1px solid #e9b44c; }
    .err { color: #8a1c1c; }
    .empty { color: #6b6b6b; }
    .list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; border: 1px solid #e6ddd2; border-radius: 10px; padding: 12px; background: #fff; flex-wrap: wrap; }
    .who { display: flex; flex-direction: column; gap: 2px; }
    .prov, .handle, .note { color: #6b6b6b; font-size: .82rem; }
    .ai { display: flex; align-items: center; gap: 8px; font-size: .85rem; }
    .ai select { padding: 6px 8px; border-radius: 8px; border: 1px solid #d8cfc3; background: #fff; }
    .state { font-size: .85rem; color: #6b6b6b; }
    .state.ok { color: #1d6b3a; }
    @media (max-width: 520px) { .row { flex-direction: column; align-items: flex-start; } }
  `],
})
export class OrganicPublishingComponent implements OnInit {
  private http = inject(HttpClient);

  providers = signal<Provider[]>([]);
  accounts = signal<Account[]>([]);
  error = signal('');
  busy = signal<number | null>(null);

  ngOnInit(): void {
    this.http.get<{ data: { providers: Provider[] } }>('/api/v1/social/connectors').subscribe({
      next: (res) => this.providers.set(res.data.providers ?? []),
      error: () => this.error.set('soc.save_failed'),
    });

    this.http.get<{ data: { accounts: Account[] } }>('/api/v1/social/accounts').subscribe({
      next: (res) => this.accounts.set(res.data.accounts ?? []),
      error: () => this.error.set('soc.save_failed'),
    });
  }

  setMode(account: Account, mode: string): void {
    this.busy.set(account.id);
    this.error.set('');

    this.http.put<{ data: Account }>(`/api/v1/social/accounts/${account.id}/ai-comments`, { mode }).subscribe({
      next: (res) => {
        this.accounts.update((list) => list.map((a) => (a.id === account.id ? { ...a, ai_comment_mode: res.data.ai_comment_mode } : a)));
        this.busy.set(null);
      },
      error: () => { this.error.set('soc.save_failed'); this.busy.set(null); },
    });
  }
}
