import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

interface PortalApproval { id: number; title: string; body: string | null; status: string; decided_at: string | null; }

interface PortalPlatform {
  provider: string; status: string; days_with_data: number; first_date: string | null; last_date: string | null;
  totals_by_currency: Record<string, { spend: number | null; impressions: number | null; clicks: number | null; conversions: number | null; conversion_value: number | null }>;
  totals_status: string; gaps: string[];
}
interface PortalData {
  client: { name: string; brand_color: string | null; logo_url: string | null; agency_name?: string | null; show_powered_by?: boolean };
  start_date: string; end_date: string; days: number; platforms: PortalPlatform[]; note: string;
}

export const PORTAL_PROVIDER_LABEL: Record<string, string> = {
  meta: 'Meta (Facebook + Instagram)', google: 'Google Ads', tiktok: 'TikTok Ads', snapchat: 'Snapchat Ads', x: 'X Ads',
};

/** Read-only client report. Print it (Save as PDF) for a branded report carrying only the agency's client branding. */
@Component({
  selector: 'app-portal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (state() === 'loading') { <p class="msg">Loading report...</p> }
    @if (state() === 'missing') { <p class="msg">This report link is not valid. It may have expired or been replaced. Ask your agency for a new one.</p> }
    @if (data(); as d) {
      <article class="report" [style.--brand]="d.client.brand_color || '#1d4ed8'">
        <header>
          @if (d.client.logo_url) { <img class="logo" [src]="d.client.logo_url" alt="" /> }
          <div>
            @if (d.client.agency_name) { <p class="agency" data-test="agency">{{ d.client.agency_name }}</p> }
            <h1>{{ d.client.name }}: advertising report</h1>
            <p class="period">{{ d.start_date }} to {{ d.end_date }}</p>
          </div>
        </header>
        <nav class="controls no-print">
          @for (n of [7, 30, 90]; track n) {
            <button type="button" [class.on]="d.days === n" (click)="load(n)">Last {{ n }} days</button>
          }
          <button type="button" class="print" (click)="print()">Download PDF</button>
        </nav>

        @if (approvals().length) {
          <section class="platform approvals no-print" data-test="approvals">
            <h2>Your approvals</h2>
            @for (a of approvals(); track a.id) {
              <div class="appr">
                <strong>{{ a.title }}</strong>
                @if (a.body) { <p class="abody">{{ a.body }}</p> }
                @if (a.status === 'approved') {
                  <p class="done">Approved{{ a.decided_at ? ' on ' + a.decided_at.slice(0, 10) : '' }}.</p>
                } @else {
                  <textarea [(ngModel)]="notes[a.id]" [name]="'n' + a.id" rows="2" placeholder="What should change? (needed only if you request changes)"></textarea>
                  <div class="acts">
                    <button type="button" class="ok" (click)="approve(a.id)" [disabled]="busyId() === a.id">Approve</button>
                    <button type="button" (click)="requestChanges(a.id)" [disabled]="busyId() === a.id || !(notes[a.id] || '').trim()">Request changes</button>
                  </div>
                }
              </div>
            }
            @if (apprError()) { <p class="gap" role="alert">{{ apprError() }}</p> }
          </section>
        }

        @for (p of d.platforms; track p.provider) {
          <section class="platform">
            <h2>{{ label(p.provider) }}</h2>
            @if (p.status === 'connected_no_data') {
              <p>Connected. No data recorded in this period yet.</p>
            } @else if (p.totals_status !== 'available') {
              <p>Totals are withheld for this platform because its records conflict. Nothing is estimated.</p>
            } @else {
              @for (cur of currencies(p); track cur) {
                <table>
                  <caption>Totals in {{ cur }} ({{ p.days_with_data }} days with data, {{ p.first_date }} to {{ p.last_date }})</caption>
                  <tbody>
                    <tr><th>Spend</th><td>{{ show(p.totals_by_currency[cur].spend) }}</td></tr>
                    <tr><th>Impressions</th><td>{{ show(p.totals_by_currency[cur].impressions) }}</td></tr>
                    <tr><th>Clicks</th><td>{{ show(p.totals_by_currency[cur].clicks) }}</td></tr>
                    <tr><th>Conversions</th><td>{{ show(p.totals_by_currency[cur].conversions) }}</td></tr>
                    <tr><th>Conversion value</th><td>{{ show(p.totals_by_currency[cur].conversion_value) }}</td></tr>
                  </tbody>
                </table>
              }
            }
            @for (g of p.gaps; track g) { <p class="gap">{{ g }}</p> }
          </section>
        } @empty {
          <p>No connected platforms yet.</p>
        }
        <footer>{{ d.note }} "Not available" means the platform did not report that number, not zero.</footer>
      @if (d.client.show_powered_by !== false) { <p class="powered" data-test="powered">Powered by Qarrarat</p> }
      </article>
    }
  `,
  styles: [`
    :host { display: block; background: #fff; color: #101828; min-height: 100vh; }
    .msg { padding: 48px 24px; text-align: center; }
    .report { max-width: 820px; margin: 0 auto; padding: 32px 24px; }
    header { display: flex; gap: 16px; align-items: center; border-bottom: 4px solid var(--brand); padding-bottom: 16px; }
    .agency { margin: 0 0 2px; font-weight: 600; color: var(--brand); }
    .powered { margin-top: 24px; font-size: 12px; opacity: .6; text-align: center; }
    .logo { max-height: 56px; max-width: 160px; }
    h1 { margin: 0; font-size: 24px; color: var(--brand); }
    .period { margin: 4px 0 0; opacity: .7; }
    .controls { display: flex; gap: 8px; margin: 16px 0; flex-wrap: wrap; }
    .controls button { border: 1px solid var(--brand); background: #fff; color: var(--brand); padding: 6px 12px; border-radius: 8px; cursor: pointer; }
    .controls button.on, .controls button.print { background: var(--brand); color: #fff; }
    .platform { margin: 24px 0; break-inside: avoid; }
    h2 { font-size: 18px; margin: 0 0 8px; }
    table { border-collapse: collapse; width: 100%; margin-bottom: 8px; }
    caption { text-align: start; font-size: 13px; opacity: .7; padding-bottom: 4px; }
    th, td { text-align: start; padding: 6px 8px; border-bottom: 1px solid #e4e7ec; }
    th { font-weight: 500; width: 45%; }
    .gap { font-size: 13px; color: #b54708; margin: 4px 0; }
    .appr { border: 1px solid #e4e7ec; border-radius: 10px; padding: 12px; margin-bottom: 10px; display: grid; gap: 8px; }
    .abody { margin: 0; white-space: pre-wrap; }
    .appr textarea { width: 100%; box-sizing: border-box; }
    .acts { display: flex; gap: 8px; }
    .acts button { border: 1px solid var(--brand); background: #fff; color: var(--brand); padding: 6px 14px; border-radius: 8px; cursor: pointer; }
    .acts button.ok { background: var(--brand); color: #fff; }
    .acts button:disabled { opacity: .5; cursor: default; }
    .done { color: #067647; margin: 0; }
    footer { margin-top: 32px; font-size: 12px; opacity: .65; }
    @media print { .no-print { display: none !important; } .report { padding: 0; } }
  `]
})
export class PortalComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  readonly data = signal<PortalData | null>(null);
  readonly state = signal<'loading' | 'ready' | 'missing'>('loading');

  readonly approvals = signal<PortalApproval[]>([]);
  readonly busyId = signal<number | null>(null);
  readonly apprError = signal('');
  notes: Record<number, string> = {};

  ngOnInit(): void { this.load(30); this.loadApprovals(); }

  private get token(): string { return this.route.snapshot.paramMap.get('token') ?? ''; }

  loadApprovals(): void {
    this.http.get<{ data: PortalApproval[] }>(`/api/v1/portal/${encodeURIComponent(this.token)}/approvals`).subscribe({
      next: (res) => this.approvals.set(res.data ?? []),
      error: () => this.approvals.set([]),
    });
  }

  private answer(id: number, path: string, body: object): void {
    this.busyId.set(id); this.apprError.set('');
    this.http.post(`/api/v1/portal/${encodeURIComponent(this.token)}/approvals/${id}/${path}`, body).subscribe({
      next: () => { this.busyId.set(null); this.loadApprovals(); },
      error: () => { this.busyId.set(null); this.apprError.set('Your answer was not saved. Please try again.'); },
    });
  }

  approve(id: number): void { this.answer(id, 'approve', {}); }
  requestChanges(id: number): void { this.answer(id, 'request-changes', { note: (this.notes[id] || '').trim() }); }

  load(days: number): void {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    this.http.get<{ success: boolean; data: PortalData }>(`/api/v1/portal/${encodeURIComponent(token)}?days=${days}`).subscribe({
      next: (res) => { this.data.set(res.data); this.state.set('ready'); },
      error: () => { this.data.set(null); this.state.set('missing'); },
    });
  }

  label(p: string): string { return PORTAL_PROVIDER_LABEL[p] ?? p; }
  currencies(p: PortalPlatform): string[] { return Object.keys(p.totals_by_currency).sort(); }
  show(v: number | null): string { return v === null || v === undefined ? 'Not available' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v); }
  print(): void { window.print(); }
}
