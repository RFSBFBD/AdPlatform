import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';

interface Comment {
  id: number; account_id: number; provider: string; author: string | null; handle: string | null;
  body: string | null; posted_at: string | null; status: string; answer_by: string | null; reply_body: string | null;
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
              </div>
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
