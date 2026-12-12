import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';

interface Media { path: string; url: string; mime: string; bytes: number; width: number | null; height: number | null; alt: string | null; }
interface Post { id: number; title: string; status: string; media: Media[] | null; }

/** What a post will actually look like: the images, in the order the reviewer set, before anyone approves it. */
@Component({
  selector: 'app-social-media-preview',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule],
  template: `
    <section class="mp">
      <h1>{{ 'socm.title' | t }}</h1>
      <p class="hint">{{ 'socm.lead' | t }}</p>

      @if (error()) { <p class="err" role="alert">{{ error() | t: { p0: reason() } }}</p> }

      @if (locked()) { <p class="locked" role="status">{{ 'socm.locked' | t }}</p> }

      @if (!locked()) {
        <div class="drop" (dragover)="onOver($event)" (dragleave)="onLeave($event)" (drop)="onDrop($event)" [class.over]="over()" (click)="picker.click()">
          <span>{{ 'socm.drop' | t }}</span>
          <input #picker type="file" accept="image/jpeg,image/png,image/webp" hidden (change)="onPick($event)" />
        </div>
        <div class="altrow">
          <label for="alt">{{ 'socm.alt' | t }}</label>
          <input id="alt" name="alt" [(ngModel)]="alt" maxlength="200" />
          <button type="button" [disabled]="!pending() || busy()" (click)="upload()">{{ (busy() ? 'socm.uploading' : 'socm.upload') | t }}</button>
        </div>
        <p class="types">{{ 'socm.types' | t }}</p>
      }

      @if (media().length === 0) {
        <p class="empty">{{ 'socm.empty' | t }}</p>
      } @else {
        <p class="count">{{ 'socm.count' | t: { p0: media().length, p1: 10 } }}</p>
        <ul class="grid">
          @for (m of media(); track m.path; let i = $index) {
            <li class="card">
              <img [src]="m.url" [alt]="m.alt || ''" loading="lazy" />
              <div class="meta">
                <span class="dim" dir="ltr">{{ m.width }}×{{ m.height }}</span>
                @if (m.alt) { <span class="alt">{{ m.alt }}</span> }
              </div>
              @if (!locked()) {
                <div class="actions">
                  <button type="button" [disabled]="i === 0 || busy()" (click)="move(i, -1)">{{ 'socm.up' | t }}</button>
                  <button type="button" [disabled]="i === media().length - 1 || busy()" (click)="move(i, 1)">{{ 'socm.down' | t }}</button>
                  <button type="button" class="danger" [disabled]="busy()" (click)="remove(i)">{{ 'socm.remove' | t }}</button>
                </div>
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [`
    .mp { max-width: 1000px; margin: 0 auto; padding: 24px 16px; }
    h1 { font-size: 1.4rem; margin: 0 0 8px; }
    .hint, .types { color: #5b5b5b; font-size: .9rem; margin: 0 0 12px; }
    .err { color: #8a1c1c; }
    .locked { background: #fdf1f1; border: 1px solid #e3b4b4; padding: 10px 12px; border-radius: 8px; }
    .drop { border: 2px dashed #c9b8a6; border-radius: 12px; padding: 28px; text-align: center; cursor: pointer; color: #6b5a49; }
    .drop.over { background: #faf3ea; border-color: #4a0e27; }
    .altrow { display: flex; gap: 8px; align-items: center; margin: 12px 0 4px; flex-wrap: wrap; }
    .altrow input { flex: 1 1 220px; padding: 8px; }
    .grid { list-style: none; padding: 0; margin: 12px 0 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
    .card { border: 1px solid #e6ddd2; border-radius: 10px; overflow: hidden; background: #fff; }
    .card img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; display: block; }
    .meta { display: flex; gap: 8px; padding: 6px 8px; font-size: .8rem; color: #6b6b6b; }
    .actions { display: flex; gap: 6px; padding: 0 8px 8px; flex-wrap: wrap; }
    button { padding: 6px 10px; border-radius: 8px; border: 1px solid #d8cfc3; background: #fff; cursor: pointer; }
    button:disabled { opacity: .5; cursor: default; }
    .danger { color: #8a1c1c; border-color: #e3b4b4; }
    @media (max-width: 520px) { .grid { grid-template-columns: 1fr; } .drop { padding: 18px; } }
  `],
})
export class SocialMediaPreviewComponent implements OnInit {
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);

  post = signal<Post | null>(null);
  media = signal<Media[]>([]);
  locked = signal(false);
  busy = signal(false);
  over = signal(false);
  error = signal('');
  reason = signal('');
  pending = signal<File | null>(null);
  alt = '';

  private id = '';

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    this.http.get<{ data: Post }>(`/api/v1/social/posts/${this.id}`).subscribe({
      next: (res) => {
        this.post.set(res.data);
        this.media.set(res.data.media ?? []);
        this.locked.set(['publishing', 'published', 'partial'].includes(res.data.status));
      },
      error: (err: HttpErrorResponse) => {
        this.reason.set(err.error?.error?.message ?? String(err.status));
        this.error.set('socm.load_failed');
      },
    });
  }

  onOver(e: DragEvent): void { e.preventDefault(); this.over.set(true); }
  onLeave(e: DragEvent): void { e.preventDefault(); this.over.set(false); }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
    const file = e.dataTransfer?.files?.[0] ?? null;
    if (file) { this.pending.set(file); this.upload(); }
  }

  onPick(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0] ?? null;
    if (file) { this.pending.set(file); this.upload(); }
  }

  upload(): void {
    const file = this.pending();
    if (!file || this.busy()) { return; }

    const body = new FormData();
    body.append('file', file);
    if (this.alt.trim()) { body.append('alt', this.alt.trim()); }

    this.busy.set(true);
    this.http.post<{ data: { media: Media[] } }>(`/api/v1/social/posts/${this.id}/media`, body).subscribe({
      next: (res) => {
        this.media.set(res.data.media);
        this.pending.set(null);
        this.alt = '';
        this.busy.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.reason.set(err.error?.error?.message ?? String(err.status));
        this.error.set('socm.upload_failed');
        this.busy.set(false);
      },
    });
  }

  move(index: number, delta: number): void {
    const next = [...this.media()];
    const target = index + delta;
    if (target < 0 || target >= next.length) { return; }
    [next[index], next[target]] = [next[target], next[index]];
    this.saveOrder(next);
  }

  remove(index: number): void {
    this.busy.set(true);
    this.http.delete<{ data: { media: Media[] } }>(`/api/v1/social/posts/${this.id}/media/${index}`).subscribe({
      next: (res) => { this.media.set(res.data.media); this.busy.set(false); },
      error: () => this.busy.set(false),
    });
  }

  private saveOrder(next: Media[]): void {
    const order = next.map((m) => this.media().findIndex((x) => x.path === m.path));
    this.busy.set(true);
    this.http.put<{ data: { media: Media[] } }>(`/api/v1/social/posts/${this.id}/media/order`, { order }).subscribe({
      next: (res) => { this.media.set(res.data.media); this.busy.set(false); },
      error: () => this.busy.set(false),
    });
  }
}
