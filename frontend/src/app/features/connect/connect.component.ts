import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { TPipe } from '../../core/i18n/t.pipe';

interface ConnectInfo { client: string; agency: string | null; branding?: { agency_name: string | null; logo_url: string | null; brand_color: string | null; show_powered_by: boolean }; expires_at: string; connect_available: boolean; }

/** Public Arabic page behind a client connect link. It explains the steps; it never asks for a password or token. */
@Component({
  selector: 'app-connect',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <main class="box">
      @if (state() === 'loading') { <p>{{ 'connect.loading' | t }}</p> }
      @if (state() === 'missing') { <h1>{{ 'connect.invalid_title' | t }}</h1><p data-test="missing">{{ 'connect.invalid_body' | t }}</p> }
      @if (state() === 'expired') { <h1>{{ 'connect.expired_title' | t }}</h1><p data-test="expired">{{ 'connect.expired_body' | t }}</p> }
      @if (state() === 'ready' && info(); as i) {
        @if (i.branding?.logo_url) { <img class="logo" [src]="i.branding?.logo_url" alt="" data-test="logo" /> }
        <h1 [style.color]="i.branding?.brand_color || null">{{ 'connect.heading' | t }}</h1>
        <p>{{ 'connect.welcome' | t:{p0: i.client, p1: (i.branding?.agency_name || i.agency || ('connect.your_agency' | t))} }}</p>
        <h2>{{ 'connect.steps_title' | t }}</h2>
        <ol>
          <li>{{ 'connect.step1' | t }}</li>
          <li>{{ 'connect.step2' | t }}</li>
          <li>{{ 'connect.step3' | t }}</li>
        </ol>
        <h2>{{ 'connect.rights_title' | t }}</h2>
        <ul>
          <li>{{ 'connect.right1' | t }}</li>
          <li>{{ 'connect.right2' | t }}</li>
          <li>{{ 'connect.right3' | t }}</li>
        </ul>
        <p class="soon" data-test="soon">{{ 'connect.soon' | t }}</p>
        <p class="small">{{ 'connect.valid_until' | t }} <bdi dir="ltr">{{ i.expires_at.slice(0, 10) }}</bdi>.</p>
      }
    </main>
  `,
  styles: [`
    :host { display: block; background: #fff; color: #101828; min-height: 100vh; }
    .box { max-width: 560px; margin: 0 auto; padding: 32px 20px; line-height: 1.8; }
    h1 { font-size: 24px; }
    .logo { max-height: 56px; max-width: 160px; display: block; margin-bottom: 8px; }
    h2 { font-size: 18px; margin-top: 24px; }
    .soon { background: #fffaeb; border: 1px solid #fedf89; padding: 12px; border-radius: 10px; }
    .small { opacity: .65; font-size: 13px; }
  `]
})
export class ConnectComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  readonly state = signal<'loading' | 'ready' | 'missing' | 'expired'>('loading');
  readonly info = signal<ConnectInfo | null>(null);

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    this.http.get<{ data: ConnectInfo }>(`/api/v1/connect/${encodeURIComponent(token)}`).subscribe({
      next: (res) => { this.info.set(res.data); this.state.set('ready'); },
      error: (e) => this.state.set(e?.status === 410 ? 'expired' : 'missing'),
    });
  }
}
