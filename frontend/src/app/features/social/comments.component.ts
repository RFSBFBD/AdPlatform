import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';

interface Comment {
  id: number; account_id: number; provider: string; author: string | null; handle: string | null;
  body: string | null; posted_at: string | null; status: string; answer_by: string | null;
  ai_draft: string | null; reply_body: string | null;
}

/**
 * The comment inbox. Each row is one comment from a page the owner publishes to, and the owner decides
 * per comment who answers: himself, or the AI while he watches. Nothing is sent from here yet.
 */
@Component({
  selector: 'app-social-comments',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, RouterLink],
  template: `
    <section class="cm">
      <div class="head">
        <div>
          <h1>{{ 'soc.inbox_title' | t }}</h1>
          <p class="hint">{{ 'soc.inbox_lead' | t }}</p>
        </div>
        <a class="back" routerLink="/social">{{ 'soc.back_organic' | t }}</a>
      </div>

      @if (error()) { <p class="err" role="alert">{{ error() | t }}</p> }

      <div class="filters" role="group" [attr.aria-label]="'soc.inbox_title' | t">
        @for (f of filters; track f.key) {
          <button type="button" class="chip" [class.on]="filter() === f.key" (click)="apply(f.key)">{{ f.label | t }}</button>
        }
      </div>

      @if (loading()) {
        <p class="empty">{{ 'soc.loading' | t }}</p>
      } @else if (comments().length === 0) {
        <p class="empty">{{ 'soc.inbox_empty' | t }}</p>
      } @else {
        <ul class="list">
          @for (c of comments(); track c.id) {
            <li class="row">
              <div class="who">
                <strong>{{ c.author || ('soc.anonymous' | t) }}</strong>
                @if (c.handle) { <span class="handle" dir="ltr">{{ c.handle }}</span> }
                <span class="prov">{{ c.provider }}</span>
              </div>
              <p class="body">{{ c.body }}</p>
              <div class="act">
                <label class="ans">
                  <span>{{ 'soc.answer_label' | t }}</span>
                  <select [ngModel]="c.answer_by || ''" (ngModelChange)="decide(c, $event)" [disabled]="busy() === c.id">
                    <option value="">{{ 'soc.answer_undecided' | t }}</option>
                    <option value="owner">{{ 'soc.answer_owner' | t }}</option>
                    <option value="ai">{{ 'soc.answer_ai' | t }}</option>
                  </select>
                </label>
                <span class="state" [class.ai]="c.answer_by === 'ai'">{{ answerLabel(c) | t }}</span>
                <button type="button" class="ghost" (click)="draft(c)" [disabled]="busy() === c.id">{{ 'soc.draft_btn' | t }}</button>
              </div>
              @if (draftFor() === c.id || c.reply_body || c.ai_draft) {
                <div class="reply">
                  <label class="rlabel" [attr.for]="'reply-' + c.id">{{ 'soc.reply_label' | t }}</label>
                  <textarea [id]="'reply-' + c.id" rows="3" [ngModel]="replyText() || c.reply_body || c.ai_draft || ''" (ngModelChange)="replyText.set($event)"></textarea>
                  <div class="ract">
                    <button type="button" class="primary" (click)="saveReply(c)" [disabled]="busy() === c.id || !(replyText() || c.reply_body || c.ai_draft)">{{ 'soc.reply_save' | t }}</button>
                    <button type="button" class="ghost" (click)="sendReply(c)" [disabled]="busy() === c.id || !(c.reply_body || replyText())">{{ 'soc.send_btn' | t }}</button>
                    <span class="note">{{ c.status === 'answered' ? ('soc.sent_ok' | t) : ('soc.reply_not_sent' | t) }}</span>
                  </div>
                </div>
              }
            </li>
          }
        </ul>
      }

      <p class="hint">{{ 'soc.reply_not_yet' | t }}</p>
    </section>
  `,
  styles: [`
    .cm { max-width: 900px; margin: 0 auto; padding: 24px 16px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    h1 { font-size: 1.4rem; margin: 0 0 8px; }
    .hint { color: #5b5b5b; font-size: .9rem; }
    .err { color: #8a1c1c; }
    .empty { color: #6b6b6b; }
    .back { color: #4a0e27; font-size: .88rem; text-decoration: none; border-bottom: 1px solid #e9b44c; padding-bottom: 2px; }
    .filters { display: flex; gap: 8px; margin: 14px 0; flex-wrap: wrap; }
    .chip { border: 1px solid #d8cfc3; background: #fff; border-radius: 999px; padding: 6px 14px; font: inherit; font-size: .85rem; cursor: pointer; color: #4a0e27; }
    .chip.on { background: #4a0e27; border-color: #4a0e27; color: #f6e9dc; }
    .list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
    .row { border: 1px solid #e6ddd2; border-radius: 10px; padding: 12px; background: #fff; display: grid; gap: 8px; }
    .who { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
    .handle, .prov { color: #6b6b6b; font-size: .82rem; }
    .body { margin: 0; line-height: 1.6; }
    .act { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .ans { display: flex; align-items: center; gap: 8px; font-size: .85rem; }
    .ans select { padding: 6px 8px; border-radius: 8px; border: 1px solid #d8cfc3; background: #fff; }
    .state { font-size: .82rem; color: #6b6b6b; }
    .ghost { border: 1px solid #d8cfc3; background: #fff; border-radius: 8px; padding: 5px 10px; font: inherit; font-size: .82rem; cursor: pointer; color: #4a0e27; }
    .ghost:disabled, .primary:disabled { opacity: .55; cursor: default; }
    .reply { display: grid; gap: 6px; border-top: 1px dashed #e6ddd2; padding-top: 8px; }
    .rlabel { font-size: .82rem; color: #6b6b6b; }
    .reply textarea { width: 100%; box-sizing: border-box; border: 1px solid #d8cfc3; border-radius: 8px; padding: 8px; font: inherit; resize: vertical; }
    .ract { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .primary { background: #4a0e27; color: #f6e9dc; border: 0; border-radius: 8px; padding: 6px 14px; font: inherit; font-size: .85rem; cursor: pointer; }
    .note { font-size: .78rem; color: #8a5a00; }
    .state.ai { color: #8a5a00; }
  `],
})
export class SocialCommentsComponent implements OnInit {
  private http = inject(HttpClient);

  comments = signal<Comment[]>([]);
  loading = signal(true);
  error = signal('');
  busy = signal<number | null>(null);
  filter = signal('received');
  draftFor = signal<number | null>(null);
  replyText = signal('');

  filters = [
    { key: 'received', label: 'soc.filter_open' },
    { key: 'all', label: 'soc.filter_all' },
    { key: 'answered', label: 'soc.filter_answered' },
  ];

  ngOnInit(): void { this.load(); }

  apply(key: string): void { this.filter.set(key); this.load(); }

  answerLabel(c: Comment): string {
    if (c.answer_by === 'ai') { return 'soc.answer_ai'; }
    if (c.answer_by === 'owner') { return 'soc.answer_owner'; }
    return 'soc.answer_undecided';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set('');
    const q = this.filter() === 'all' ? '' : `?status=${this.filter()}`;
    this.http.get<{ data: { comments: Comment[] } }>(`/api/v1/social/comments${q}`).subscribe({
      next: (res) => { this.comments.set(res.data.comments); this.loading.set(false); },
      error: () => { this.error.set('soc.inbox_failed'); this.loading.set(false); },
    });
  }

  draft(c: Comment): void {
    this.busy.set(c.id);
    this.error.set('');
    this.http.post<{ data: { draft: string } }>(`/api/v1/social/comments/${c.id}/draft`, {}).subscribe({
      next: (res) => {
        this.comments.set(this.comments().map((x) => x.id === c.id ? { ...x, ai_draft: res.data.draft } : x));
        this.draftFor.set(c.id);
        this.replyText.set(res.data.draft);
        this.busy.set(null);
      },
      error: (err) => {
        // The API answers 422 with ai_not_configured when no working key exists; say that plainly.
        this.error.set(err?.error?.error?.code === 'ai_not_configured' ? 'soc.ai_not_configured' : 'soc.draft_failed');
        this.draftFor.set(c.id);
        this.replyText.set(c.reply_body || '');
        this.busy.set(null);
      },
    });
  }

  saveReply(c: Comment): void {
    const text = this.replyText();
    if (!text) { return; }
    this.busy.set(c.id);
    this.error.set('');
    this.http.put<{ data: { reply_body: string } }>(`/api/v1/social/comments/${c.id}/reply`, { reply_body: text }).subscribe({
      next: (res) => {
        this.comments.set(this.comments().map((x) => x.id === c.id ? { ...x, reply_body: res.data.reply_body } : x));
        this.busy.set(null);
      },
      error: () => { this.error.set('soc.reply_save_failed'); this.busy.set(null); },
    });
  }

  sendReply(c: Comment): void {
    this.busy.set(c.id);
    this.error.set('');
    this.http.post<{ data: { url: string | null } }>(`/api/v1/social/comments/${c.id}/send`, {}).subscribe({
      next: () => {
        this.comments.set(this.comments().map((x) => x.id === c.id ? { ...x, status: 'answered' } : x));
        this.busy.set(null);
      },
      error: (err) => {
        const code = err?.error?.error?.code;
        this.error.set(code === 'sending_disabled' ? 'soc.send_disabled'
          : code === 'provider_refused' ? 'soc.send_refused'
          : code === 'no_reply_text' ? 'soc.send_no_text'
          : 'soc.send_failed');
        this.busy.set(null);
      },
    });
  }

  decide(c: Comment, value: string): void {
    if (!value) { return; }
    this.busy.set(c.id);
    this.error.set('');
    this.http.put<{ data: { answer_by: string } }>(`/api/v1/social/comments/${c.id}`, { answer_by: value }).subscribe({
      next: (res) => {
        this.comments.set(this.comments().map((x) => x.id === c.id ? { ...x, answer_by: res.data.answer_by } : x));
        this.busy.set(null);
      },
      error: () => { this.error.set('soc.answer_failed'); this.busy.set(null); },
    });
  }
}
