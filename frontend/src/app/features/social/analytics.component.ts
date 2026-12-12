import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';

interface Day { date: string; posts: number; comments: number; }
interface ProviderRow { provider: string; accounts: number; posts: number; comments: number; }
interface Totals {
  posts: number; published: number; scheduled: number; drafts: number;
  comments: number; comments_open: number; comments_answered: number; accounts: number;
}

/** Organic numbers only. Paid ads keep their own reporting; this page never mixes the two paths. */
@Component({
  selector: 'app-social-analytics',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, RouterLink],
  template: `
    <section class="an">
      <div class="head">
        <div>
          <h1>{{ 'soc.an_title' | t }}</h1>
          <p class="hint">{{ 'soc.an_lead' | t }}</p>
        </div>
        <div class="right">
          <div class="range" role="group">
            @for (r of ranges; track r) {
              <button type="button" class="chip" [class.on]="days() === r" (click)="setDays(r)">{{ r }} {{ 'soc.an_days' | t }}</button>
            }
          </div>
          <a class="back" routerLink="/social">{{ 'soc.back_organic' | t }}</a>
        </div>
      </div>

      @if (error()) { <p class="err" role="alert">{{ error() | t }}</p> }

      @if (totals(); as t) {
        <p class="source-note">{{ 'soc.an_source_note' | t }}</p>
        <div class="cards">
          <div class="card"><span class="n">{{ t.posts }}</span><span class="l">{{ 'soc.an_posts' | t }}</span><span class="src">{{ 'soc.an_src_posts' | t }}</span></div>
          <div class="card"><span class="n">{{ t.published }}</span><span class="l">{{ 'soc.an_published' | t }}</span><span class="src">{{ 'soc.an_src_published' | t }}</span></div>
          <div class="card"><span class="n">{{ t.drafts }}</span><span class="l">{{ 'soc.an_drafts' | t }}</span></div>
          <div class="card"><span class="n">{{ t.comments }}</span><span class="l">{{ 'soc.an_comments' | t }}</span><span class="src">{{ 'soc.an_src_comments' | t }}</span></div>
          <div class="card"><span class="n">{{ t.comments_open }}</span><span class="l">{{ 'soc.an_open' | t }}</span></div>
          <div class="card"><span class="n">{{ t.accounts }}</span><span class="l">{{ 'soc.an_accounts' | t }}</span><span class="src">{{ 'soc.an_src_accounts' | t }}</span></div>
        </div>

        <h2>{{ 'soc.an_posts_chart' | t }}</h2>
        <div class="chart">
          <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" role="img" [attr.aria-label]="'soc.an_posts_chart' | t">
            @for (b of postBars(); track b.date) {
              <rect [attr.x]="b.x" [attr.y]="b.y" [attr.width]="b.w" [attr.height]="b.h" rx="2" fill="#4a0e27"></rect>
            }
            <line x1="0" [attr.y1]="H" [attr.x2]="W" [attr.y2]="H" stroke="#d8cfc3" stroke-width="1"></line>
          </svg>
          <div class="axis"><span>{{ firstDay() }}</span><span>{{ lastDay() }}</span></div>
        </div>

        <h2>{{ 'soc.an_comments_chart' | t }}</h2>
        <div class="chart">
          <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="none" role="img" [attr.aria-label]="'soc.an_comments_chart' | t">
            <polyline [attr.points]="commentLine()" fill="none" stroke="#e9b44c" stroke-width="2.5"></polyline>
            @for (p of commentPoints(); track p.date) {
              <circle [attr.cx]="p.x" [attr.cy]="p.y" r="2.5" fill="#e9b44c"></circle>
            }
            <line x1="0" [attr.y1]="H" [attr.x2]="W" [attr.y2]="H" stroke="#d8cfc3" stroke-width="1"></line>
          </svg>
          <div class="axis"><span>{{ firstDay() }}</span><span>{{ lastDay() }}</span></div>
        </div>

        <h2>{{ 'soc.an_by_provider' | t }}</h2>
        @if (providers().length === 0) {
          <p class="empty">{{ 'soc.an_no_accounts' | t }}</p>
        } @else {
          <ul class="plist">
            @for (p of providers(); track p.provider) {
              <li class="prow">
                <span class="pname">{{ p.provider }}</span>
                <div class="pbar"><span [style.width.%]="providerWidth(p)"></span></div>
                <span class="pnum">{{ p.posts }} {{ 'soc.an_posts' | t }} · {{ p.comments }} {{ 'soc.an_comments' | t }}</span>
              </li>
            }
          </ul>
        }
      } @else if (!error()) {
        <p class="empty">{{ 'soc.loading' | t }}</p>
      }
    </section>
  `,
  styles: [`
    .an { max-width: 960px; margin: 0 auto; padding: 24px 16px; }
    .head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
    h1 { font-size: 1.4rem; margin: 0 0 8px; }
    h2 { font-size: 1rem; margin: 24px 0 10px; }
    .hint { color: #5b5b5b; font-size: .9rem; margin: 0; }
    .err { color: #8a1c1c; }
    .empty { color: #6b6b6b; }
    .right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .range { display: flex; gap: 6px; }
    .chip { border: 1px solid #d8cfc3; background: #fff; border-radius: 999px; padding: 5px 12px; font: inherit; font-size: .82rem; cursor: pointer; color: #4a0e27; }
    .chip.on { background: #4a0e27; border-color: #4a0e27; color: #f6e9dc; }
    .back { color: #4a0e27; font-size: .88rem; text-decoration: none; border-bottom: 1px solid #e9b44c; padding-bottom: 2px; }
    .cards { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-top: 18px; }
    .card { background: #fff; border: 1px solid #e6ddd2; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
    .card .n { font-size: 1.5rem; font-weight: 700; color: #4a0e27; }
    .card .l { font-size: .8rem; color: #6b6b6b; }
    .card .src { font-size: .7rem; color: #8a8a8a; }
    .source-note { background: #fdf6ec; border: 1px solid #e9b44c; color: #5b3a00; border-radius: 10px; padding: 8px 12px; font-size: .82rem; margin: 14px 0 0; }
    .chart { background: #fff; border: 1px solid #e6ddd2; border-radius: 12px; padding: 10px 12px 6px; }
    .chart svg { width: 100%; height: 160px; display: block; }
    .axis { display: flex; justify-content: space-between; font-size: .75rem; color: #8a8a8a; padding-top: 4px; direction: ltr; }
    .plist { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
    .prow { display: grid; grid-template-columns: 90px 1fr auto; align-items: center; gap: 10px; background: #fff; border: 1px solid #e6ddd2; border-radius: 10px; padding: 10px 12px; }
    .pname { font-weight: 600; font-size: .9rem; }
    .pbar { background: #f3ece3; border-radius: 999px; height: 8px; overflow: hidden; }
    .pbar span { display: block; height: 100%; background: #e9b44c; }
    .pnum { font-size: .8rem; color: #6b6b6b; }
    @media (max-width: 820px) { .cards { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 520px) { .cards { grid-template-columns: repeat(2, 1fr); } .prow { grid-template-columns: 70px 1fr; } .pnum { grid-column: 1 / -1; } }
  `],
})
export class SocialAnalyticsComponent implements OnInit {
  private http = inject(HttpClient);

  readonly W = 600;
  readonly H = 160;
  ranges = [7, 30, 90];

  days = signal(30);
  daily = signal<Day[]>([]);
  totals = signal<Totals | null>(null);
  providers = signal<ProviderRow[]>([]);
  error = signal('');

  postBars = computed(() => {
    const d = this.daily();
    const max = Math.max(1, ...d.map((x) => x.posts));
    const step = this.W / Math.max(1, d.length);
    return d.map((x, i) => {
      const h = (x.posts / max) * (this.H - 6);
      return { date: x.date, x: i * step + step * 0.15, y: this.H - h, w: Math.max(1, step * 0.7), h };
    });
  });

  commentPoints = computed(() => {
    const d = this.daily();
    const max = Math.max(1, ...d.map((x) => x.comments));
    // Keep the first and last dot fully inside the box: a dot centred on the edge is cut in half.
    const pad = 3;
    const span = this.W - pad * 2;
    const step = d.length > 1 ? span / (d.length - 1) : span;
    return d.map((x, i) => ({ date: x.date, x: pad + i * step, y: this.H - (x.comments / max) * (this.H - 8) }));
  });

  commentLine = computed(() => this.commentPoints().map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));

  firstDay = computed(() => this.daily()[0]?.date?.slice(5) ?? '');
  lastDay = computed(() => this.daily()[this.daily().length - 1]?.date?.slice(5) ?? '');

  ngOnInit(): void { this.load(); }

  setDays(d: number): void { this.days.set(d); this.load(); }

  providerWidth(p: ProviderRow): number {
    const max = Math.max(1, ...this.providers().map((x) => x.posts + x.comments));
    return Math.round(((p.posts + p.comments) / max) * 100);
  }

  private load(): void {
    this.error.set('');
    this.http.get<{ data: { totals: Totals; daily: Day[]; by_provider: ProviderRow[] } }>(
      `/api/v1/social/analytics?days=${this.days()}`,
    ).subscribe({
      next: (res) => {
        this.totals.set(res.data.totals);
        this.daily.set(res.data.daily);
        this.providers.set(res.data.by_provider);
      },
      error: () => this.error.set('soc.an_failed'),
    });
  }
}
