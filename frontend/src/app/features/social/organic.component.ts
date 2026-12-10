import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { TPipe } from '../../core/i18n/t.pipe';
import { SOCIAL_OAUTH_PROVIDER_KEY } from '../accounts/oauth-callback';

interface Provider { key: string; label: string; capabilities: { publish: boolean; metrics: boolean; notes?: string }; connected_accounts: number; configured: boolean; oauth_ready: boolean; }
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
      @if (notice()) { <p class="ok" role="status">{{ notice() | t }}</p> }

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
                  {{ a.provider }}@if (a.account_type === 'instagram_business') { · {{ 'soc.ig' | t }} } @else if (a.account_type === 'facebook_page') { · {{ 'soc.fb_page' | t }} }
                </span>
                @if (a.handle) { <span class="handle" dir="ltr">{{ a.handle }}</span> }
              </div>
              <div class="side">
                <span class="badge" [class.warn]="a.status !== 'connected'">{{ statusKey(a.status) | t }}</span>
                @if (a.status !== 'connected') {
                  <button type="button" class="btn" (click)="connect(a.provider)" [disabled]="connecting() === a.provider">
                    {{ (connecting() === a.provider ? 'soc.connecting' : 'soc.reconnect_btn') | t }}
                  </button>
                }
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
            <div class="side">
              <span class="state" [class.ok]="p.connected_accounts > 0">
                {{ p.connected_accounts > 0 ? ('soc.accounts' | t) + ' (' + p.connected_accounts + ')' : '—' }}
              </span>
              @if (p.oauth_ready) {
                <button type="button" class="btn" (click)="connect(p.key)" [disabled]="connecting() === p.key">
                  {{ (connecting() === p.key ? 'soc.connecting' : 'soc.connect_btn') | t }}
                </button>
              } @else {
                <span class="state">{{ 'soc.oauth_unavailable' | t }}</span>
              }
            </div>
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
    .ok { color: #1d6b3a; }
    .empty { color: #6b6b6b; }
    .list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; border: 1px solid #e6ddd2; border-radius: 10px; padding: 12px; background: #fff; flex-wrap: wrap; }
    .who { display: flex; flex-direction: column; gap: 2px; }
    .prov, .handle, .note { color: #6b6b6b; font-size: .82rem; }
    .side { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .ai { display: flex; align-items: center; gap: 8px; font-size: .85rem; }
    .ai select { padding: 6px 8px; border-radius: 8px; border: 1px solid #d8cfc3; background: #fff; }
    .state { font-size: .85rem; color: #6b6b6b; }
    .state.ok { color: #1d6b3a; }
    .badge { font-size: .78rem; padding: 3px 8px; border-radius: 999px; background: #eaf5ee; color: #1d6b3a; border: 1px solid #cfe6d8; }
    .badge.warn { background: #fdf3e2; color: #8a5a00; border-color: #efd9ac; }
    .btn { padding: 7px 12px; border-radius: 8px; border: 1px solid #4a0e27; background: #4a0e27; color: #fff; font-size: .85rem; cursor: pointer; }
    .btn[disabled] { opacity: .6; cursor: default; }
    @media (max-width: 520px) { .row { flex-direction: column; align-items: flex-start; } }
  `],
})
export class OrganicPublishingComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);

  providers = signal<Provider[]>([]);
  accounts = signal<Account[]>([]);
  error = signal('');
  notice = signal('');
  busy = signal<number | null>(null);
  connecting = signal<string | null>(null);

  private readonly onMessage = (event: MessageEvent): void => {
    if (event.data !== 'qarrarat-social-oauth-done') return;
    this.notice.set('soc.oauth_done');
    this.loadAccounts();
  };

  ngOnInit(): void {
    this.loadProviders();
    this.loadAccounts();
    window.addEventListener('message', this.onMessage);
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onMessage);
  }

  private loadProviders(): void {
    this.http.get<{ data: { providers: Provider[] } }>('/api/v1/social/connectors').subscribe({
      next: (res) => this.providers.set(res.data.providers ?? []),
      error: () => this.error.set('soc.save_failed'),
    });
  }

  private loadAccounts(): void {
    this.http.get<{ data: { accounts: Account[] } }>('/api/v1/social/accounts').subscribe({
      next: (res) => this.accounts.set(res.data.accounts ?? []),
      error: () => this.error.set('soc.save_failed'),
    });
  }

  /**
   * Opens the platform's own sign-in page. The token is exchanged on the server and never touches
   * this page: all the browser sees is the address the server built.
   */
  connect(provider: string): void {
    this.connecting.set(provider);
    this.error.set('');
    this.notice.set('');
    const redirectUri = window.location.origin + '/accounts';

    this.http.get<{ success: boolean; data: { auth_url: string } }>(
      `/api/v1/social/oauth/${provider}/redirect?redirect_uri=${encodeURIComponent(redirectUri)}`
    ).subscribe({
      next: (res) => {
        this.connecting.set(null);
        if (!res?.data?.auth_url) { this.error.set('soc.oauth_failed'); return; }
        window.localStorage.setItem(SOCIAL_OAUTH_PROVIDER_KEY, provider);
        window.open(res.data.auth_url, '_blank', 'width=600,height=700');
      },
      error: (err) => {
        this.connecting.set(null);
        this.error.set(this.reasonKey(err?.error?.error?.code));
      },
    });
  }

  private reasonKey(code: string | undefined): string {
    switch (code) {
      case 'provider_not_configured': return 'soc.oauth_not_configured';
      case 'redirect_not_allowed': return 'soc.oauth_redirect_not_allowed';
      case 'invalid_state': return 'soc.oauth_invalid_state';
      case 'provider_rejected': return 'soc.oauth_provider_refused';
      default: return 'soc.oauth_failed';
    }
  }

  statusKey(status: string): string {
    switch (status) {
      case 'connected': return 'soc.st_connected';
      case 'expired': return 'soc.st_expired';
      case 'revoked': return 'soc.st_revoked';
      default: return 'soc.st_other';
    }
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
