import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';

interface Account { id: number; provider: string; account_type: string | null; name: string; handle: string | null; }

/**
 * One post, and the person says where it goes: everything, Facebook alone, Facebook and Instagram,
 * or a hand-picked set. Nothing is added to the target list that the person did not choose.
 */
@Component({
  selector: 'app-social-composer',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule],
  template: `
    <section class="cmp">
      <h1>{{ 'soc.c_title' | t }}</h1>
      <p class="hint">{{ 'soc.c_lead' | t }}</p>

      @if (error()) { <p class="err" role="alert">{{ error() | t: { p0: reason() } }}</p> }

      @if (accounts().length === 0) {
        <p class="empty">{{ 'soc.c_no_accounts' | t }}</p>
      } @else {
        <form (ngSubmit)="create()">
          <label class="field">
            <span>{{ 'soc.c_post_title' | t }}</span>
            <input name="title" [(ngModel)]="title" maxlength="200" required />
          </label>

          <label class="field">
            <span>{{ 'soc.c_body' | t }}</span>
            <textarea name="body" [(ngModel)]="body" rows="5" maxlength="5000" required></textarea>
          </label>

          <fieldset class="targets">
            <legend>{{ 'soc.c_targets' | t }}</legend>
            <div class="quick">
              <button type="button" (click)="pickAll()">{{ 'soc.c_all' | t }}</button>
              <button type="button" (click)="pickFacebook()">{{ 'soc.c_facebook' | t }}</button>
              <button type="button" (click)="pickFacebookInstagram()">{{ 'soc.c_fb_ig' | t }}</button>
              <button type="button" (click)="clearPick()">{{ 'soc.c_manual' | t }}</button>
            </div>

            <ul class="accounts">
              @for (a of accounts(); track a.id) {
                <li>
                  <label>
                    <input type="checkbox" [checked]="chosen().includes(a.id)" (change)="toggle(a.id)" />
                    <span>{{ a.name }}</span>
                    <span class="prov">{{ a.provider }}</span>
                    @if (a.handle) { <span class="handle" dir="ltr">{{ a.handle }}</span> }
                  </label>
                </li>
              }
            </ul>
            <p class="count">{{ chosen().length }}</p>
          </fieldset>

          <button type="submit" class="primary" [disabled]="busy() || !title.trim() || !body.trim() || chosen().length === 0">
            {{ (busy() ? 'soc.c_creating' : 'soc.c_create') | t }}
          </button>
        </form>
      }
    </section>
  `,
  styles: [`
    .cmp { max-width: 820px; margin: 0 auto; padding: 24px 16px; }
    h1 { font-size: 1.4rem; margin: 0 0 8px; }
    .hint { color: #5b5b5b; font-size: .9rem; }
    .err { color: #8a1c1c; }
    .field { display: flex; flex-direction: column; gap: 6px; margin: 14px 0; }
    .field input, .field textarea { padding: 10px; border: 1px solid #d8cfc3; border-radius: 8px; font: inherit; }
    .targets { border: 1px solid #e6ddd2; border-radius: 10px; padding: 12px; margin: 14px 0; }
    legend { padding: 0 6px; font-weight: 600; }
    .quick { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .quick button { padding: 6px 10px; border-radius: 8px; border: 1px solid #d8cfc3; background: #fff; cursor: pointer; }
    .accounts { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
    .accounts label { display: flex; gap: 8px; align-items: center; font-size: .92rem; }
    .prov, .handle, .count { color: #6b6b6b; font-size: .82rem; }
    .primary { margin-top: 8px; padding: 10px 16px; border-radius: 10px; border: 0; background: #4a0e27; color: #fff; cursor: pointer; }
    .primary:disabled { opacity: .55; cursor: default; }
  `],
})
export class SocialComposerComponent implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);

  accounts = signal<Account[]>([]);
  chosen = signal<number[]>([]);
  busy = signal(false);
  error = signal('');
  reason = signal('');

  title = '';
  body = '';

  ngOnInit(): void {
    this.http.get<{ data: { accounts: Account[] } }>('/api/v1/social/accounts').subscribe({
      next: (res) => this.accounts.set(res.data.accounts ?? []),
      error: (err: HttpErrorResponse) => { this.reason.set(String(err.status)); this.error.set('soc.c_failed'); },
    });
  }

  toggle(id: number): void {
    this.chosen.update((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  pickAll(): void { this.chosen.set(this.accounts().map((a) => a.id)); }

  /** Facebook alone: Meta connections that are a Page, never an Instagram business account. */
  pickFacebook(): void {
    this.chosen.set(this.accounts()
      .filter((a) => a.provider === 'meta' && a.account_type !== 'instagram_business')
      .map((a) => a.id));
  }

  /** Both doors on Meta: the Page and the Instagram business account, if the owner connected it. */
  pickFacebookInstagram(): void {
    this.chosen.set(this.accounts().filter((a) => a.provider === 'meta').map((a) => a.id));
  }

  clearPick(): void { this.chosen.set([]); }

  create(): void {
    if (this.chosen().length === 0) { this.error.set('soc.c_none'); this.reason.set(''); return; }

    this.busy.set(true);
    this.error.set('');

    this.http.post<{ data: { id: number } }>('/api/v1/social/posts', {
      title: this.title.trim(),
      body: this.body.trim(),
      accounts: this.chosen(),
    }).subscribe({
      next: (res) => { this.busy.set(false); this.router.navigate(['/social/posts', res.data.id, 'media']); },
      error: (err: HttpErrorResponse) => {
        this.reason.set(err.error?.message ?? err.error?.error?.message ?? String(err.status));
        this.error.set('soc.c_failed');
        this.busy.set(false);
      },
    });
  }
}
