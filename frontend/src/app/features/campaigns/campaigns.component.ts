import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { Router } from '@angular/router';

export interface CampaignListItem {
  id: number;
  external_campaign_id: string;
  name: string;
  provider: string;
  status: string;
  objective: string | null;
  daily_budget: number | null;
  lifetime_budget: number | null;
  currency: string;
  account_name: string;
  metrics: {
    spend: number;
    impressions: number;
    clicks: number;
    conversions: number;
    conversion_value: number;
    roas: number;
    cpc: number;
    ctr: number;
  };
}

@Component({
  selector: 'app-campaigns-feature',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, EmptyStateComponent, BadgeComponent, ButtonComponent, ModalComponent, IconComponent],
  template: `
    <div class="campaigns-page">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h2 class="title">{{ 'campaigns.campaigns' | t }}</h2>
          <p class="subtitle">{{ 'campaigns.advertising_campaigns_across_meta_facebook' | t }}</p>
        </div>
      </div>

      <!-- Controls & Search Bar -->
      <div class="controls-card">
        <div class="search-box">
          <input 
            type="text" 
            [placeholder]="'campaigns.search_campaigns_by_name_or' | t" 
            [(ngModel)]="searchQuery" 
            (keyup.enter)="loadCampaigns()"
            class="form-input input-search" 
          />
          <app-button variant="primary" size="sm" (clicked)="loadCampaigns()">{{ 'campaigns.search' | t }}</app-button>
        </div>

        <div class="filter-group">
          <!-- Platform Filter -->
          <select [(ngModel)]="selectedProvider" (change)="loadCampaigns()" class="form-input select-filter">
            <option value="">{{ 'campaigns.all_platforms' | t }}</option>
            <option value="meta">Meta Ads</option>
            <option value="google">Google Ads</option>
            <option value="tiktok">TikTok Ads</option>
            <option value="snapchat">Snapchat Ads</option>
          </select>

          <!-- Status Filter -->
          <select [(ngModel)]="selectedStatus" (change)="loadCampaigns()" class="form-input select-filter">
            <option value="">{{ 'campaigns.all_statuses' | t }}</option>
            <option value="ACTIVE">{{ 'campaigns.active' | t }}</option>
            <option value="PAUSED">{{ 'campaigns.paused' | t }}</option>
          </select>
        </div>
      </div>

      @if (!selectedProvider) {
        <p class="state-note-inline">{{ 'campaigns.all_platforms_excludes_snapchat_its' | t }}</p>
      }

      <!-- Campaign List Table -->
      @if (isLoading()) {
        <div class="loading-state">
          {{ 'campaigns.loading_campaigns' | t }}
          @if (slowLoading()) { <p class="slow-note">{{ 'campaigns.server_waking' | t }}</p> }
        </div>
      } @else if (campaigns().length > 0) {
        <div class="table-card" tabindex="0" role="region" [attr.aria-label]="'campaigns.table_region' | t">
          <table class="campaigns-table">
            <thead>
              <tr>
                <th class="col-name">{{ 'campaigns.campaign' | t }}</th>
                <th>{{ 'campaigns.platform' | t }}</th>
                <th>{{ 'campaigns.account' | t }}</th>
                <th>{{ 'campaigns.status' | t }}</th>
                <th>{{ 'campaigns.spend' | t }}</th>
                <th>{{ 'campaigns.impressions' | t }}</th>
                <th>{{ 'campaigns.clicks' | t }}</th>
                <th>{{ 'campaigns.conversions' | t }}</th>
                <th>ROAS</th>
                <th>{{ 'campaigns.action' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (camp of campaigns(); track camp.id) {
                <tr class="campaign-row" (click)="openDetails(camp)">
                  <td class="col-name">
                    <div class="campaign-info">
                      <span class="campaign-name">{{ camp.name }}</span>
                      <span class="campaign-meta">{{ 'campaigns.id_obj' | t:{p0: (camp.external_campaign_id), p1: (camp.objective || ('campaigns.n_a' | t))} }}</span>
                    </div>
                  </td>
                  <td [attr.data-label]="'campaigns.platform' | t">
                    <span [class]="'platform-badge ' + camp.provider">
                      <app-icon [name]="camp.provider" [size]="15"></app-icon>
                      <span>{{ camp.provider | uppercase }}</span>
                    </span>
                  </td>
                  <td class="account-cell" [attr.data-label]="'campaigns.account' | t">{{ camp.account_name || ('campaigns.n_a' | t) }}</td>
                  <td [attr.data-label]="'campaigns.status' | t">
                    <app-badge [variant]="camp.status === 'ACTIVE' || camp.status === 'ENABLED' ? 'success' : 'neutral'">
                      {{ statusLabel(camp.status) }}
                    </app-badge>
                  </td>
                  <td class="font-semibold" [attr.data-label]="'campaigns.spend' | t">{{ camp.metrics.spend | currency:camp.currency:'symbol':'1.2-2' }}</td>
                  <td [attr.data-label]="'campaigns.impressions' | t">{{ camp.metrics.impressions | number }}</td>
                  <td [attr.data-label]="'campaigns.clicks' | t">{{ camp.metrics.clicks | number }}</td>
                  <td [attr.data-label]="'campaigns.conversions' | t">{{ camp.metrics.conversions | number }}</td>
                  <td class="roas-cell" data-label="ROAS">{{ camp.metrics.roas }}x</td>
                  <td [attr.data-label]="'campaigns.action' | t">
                    <app-button variant="ghost" size="sm" (clicked)="$event.stopPropagation(); openDetails(camp)">
                      {{ 'campaigns.details' | t }}
                    </app-button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (loadError()) {
        <div class="state-error" role="alert" data-testid="campaigns-error">
          <strong>{{ 'campaigns.campaigns_could_not_be_loaded' | t }}</strong>
          <span>{{ loadError() }}</span>
        </div>
      } @else {
        <app-empty-state
          [title]="'campaigns.no_campaigns_found' | t"
          [description]="'campaigns.no_advertising_campaigns_match_the' | t"
          [actionLabel]="'campaigns.connect_an_ad_account' | t"
          (actionClicked)="goToIntegrations()"
        />
      }

      <!-- Campaign Drilldown Modal -->
      <app-modal [isOpen]="isModalOpen()" [title]="selectedCampaign()?.name || ('campaigns.campaign_details' | t)" (close)="isModalOpen.set(false)">
        @if (selectedCampaign(); as camp) {
          <div class="drilldown-content">
            <div class="drilldown-summary">
              <div><strong>{{ 'campaigns.platform_2' | t }}</strong> {{ camp.provider | uppercase }}</div>
              <div><strong>{{ 'campaigns.account_2' | t }}</strong> {{ camp.account_name }}</div>
              <div><strong>{{ 'campaigns.status_2' | t }}</strong> {{ statusLabel(camp.status) }}</div>
              <div><strong>{{ 'campaigns.currency' | t }}</strong> {{ camp.currency }}</div>
              <div><strong>{{ 'campaigns.daily_budget' | t }}</strong> {{ camp.daily_budget ? (camp.daily_budget | currency:camp.currency) : ('campaigns.unset' | t) }}</div>
              <div><strong>{{ 'campaigns.external_id' | t }}</strong> <code>{{ camp.external_campaign_id }}</code></div>
            </div>

            <h4 class="metrics-subheading">{{ 'campaigns.aggregated_performance_selected_window' | t }}</h4>
            <div class="metrics-pill-grid">
              <div class="metric-box">
                <span class="label">{{ 'campaigns.spend' | t }}</span>
                <span class="val">{{ camp.metrics.spend | currency:camp.currency:'symbol':'1.2-2' }}</span>
              </div>
              <div class="metric-box">
                <span class="label">{{ 'campaigns.clicks' | t }}</span>
                <span class="val">{{ camp.metrics.clicks | number }}</span>
              </div>
              <div class="metric-box">
                <span class="label">{{ 'campaigns.conversions' | t }}</span>
                <span class="val">{{ camp.metrics.conversions | number }}</span>
              </div>
              <div class="metric-box">
                <span class="label">ROAS</span>
                <span class="val">{{ camp.metrics.roas }}x</span>
              </div>
              <div class="metric-box">
                <span class="label">{{ 'campaigns.avg_cpc' | t }}</span>
                <span class="val">{{ camp.metrics.cpc | currency:camp.currency:'symbol':'1.2-2' }}</span>
              </div>
              <div class="metric-box">
                <span class="label">{{ 'campaigns.avg_ctr' | t }}</span>
                <span class="val">{{ camp.metrics.ctr }}%</span>
              </div>
            </div>
          </div>
        }
        <div footer>
          <app-button variant="outline" size="sm" (clicked)="isModalOpen.set(false)">{{ 'campaigns.close' | t }}</app-button>
        </div>
      </app-modal>
    </div>
  `,
  styles: [`
    .campaigns-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .title {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .subtitle {
      font-size: 0.875rem;
      color: var(--text-muted);
      margin-top: 0.25rem;
    }

    .controls-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md, 8px);
      padding: 1rem;
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .search-box {
      display: flex;
      gap: 0.5rem;
      flex: 1;
      min-width: 280px;
    }

    .input-search {
      flex: 1;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-sm, 6px);
      background: var(--bg-surface-hover);
      color: var(--text-main);
      font-size: 0.875rem;

      &:focus {
        outline: none;
        border-color: var(--color-primary, var(--brand-gold));
      }
    }

    .filter-group {
      display: flex;
      gap: 0.75rem;
    }

    .select-filter {
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--input-border, var(--border-color));
      border-radius: var(--border-radius-sm, 6px);
      background-color: var(--input-bg, #131b2e);
      color: var(--input-text, #f8fafc);
      font-size: 0.875rem;
      cursor: pointer;

      option {
        background-color: var(--bg-surface, #0f172a);
        color: var(--text-main, #f8fafc);
        padding: 0.5rem;
      }

      &:focus {
        outline: none;
        border-color: var(--color-primary, var(--brand-gold));
      }
    }

    .table-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md, 8px);
      overflow-x: auto;
      scrollbar-gutter: stable;

      &:focus-visible {
        outline: 2px solid var(--brand-gold, #e9b44c);
        outline-offset: 2px;
      }
    }

    .campaigns-table {
      width: 100%;
      border-collapse: collapse;
      text-align: start;
      font-size: 0.875rem;

      th {
        padding: 0.75rem 0.6rem;
        background: var(--bg-surface-hover);
        border-bottom: 1px solid var(--border-color);
        color: var(--text-muted);
        font-weight: 600;
        white-space: nowrap;
      }

      td {
        padding: 0.875rem 0.6rem;
        border-bottom: 1px solid var(--border-color);
        color: var(--text-main);
        white-space: nowrap;
      }

      /* The identity column stays in view while the rest scrolls, so a narrow screen
         never shows a row whose campaign name has been cut off. */
      th.col-name,
      td.col-name {
        position: sticky;
        inset-inline-start: 0;
        z-index: 1;
        background: var(--bg-surface);
        white-space: normal;
        min-width: 170px;
      }

      th.col-name {
        background: var(--bg-surface-hover);
        z-index: 2;
      }

      app-badge {
        display: inline-block;
        white-space: nowrap;
      }

      tr.campaign-row:hover {
        background-color: var(--bg-surface-hover);
        cursor: pointer;
      }
    }

    .campaign-info {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }

    .campaign-name {
      font-weight: 600;
      color: var(--text-main);
    }

    .campaign-meta {
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .platform-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      white-space: nowrap;
      background-color: #475569;
      color: #fff;
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.2rem 0.5rem;
      border-radius: 4px;
      color: #fff;

      &.meta { background-color: #0866ff; }
      &.google { background-color: #ea4335; }
      &.tiktok { background-color: #000000; }
    }

    .account-cell {
      color: var(--text-muted);
      font-size: 0.8125rem;
    }

    .font-semibold {
      font-weight: 600;
    }

    .roas-cell {
      font-weight: 700;
      color: var(--success, #10b981);
    }

    .state-error { display:flex; flex-direction:column; gap:4px; padding:12px 16px; border-radius:8px; background:#fef2f2; border:1px solid #fecaca; color:#991b1b; font-size:0.875rem; }
    .state-note-inline { margin:0 0 12px; font-size:0.8125rem; color:#475569; }
    .loading-state {
      padding: 3rem;
      text-align: center;
      color: var(--text-muted);
    }
    .slow-note { margin: 10px 0 0; font-size: 0.82rem; color: var(--text-subtle); }

    .drilldown-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .drilldown-summary {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 0.5rem;
      font-size: 0.875rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-color);
    }

    .metrics-subheading {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--text-main);
    }

    .metrics-pill-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
    }

    .metric-box {
      background: var(--bg-surface-hover);
      border-radius: 6px;
      padding: 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;

      .label {
        font-size: 0.75rem;
        color: var(--text-muted);
      }

      .val {
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-main);
      }
    }
  
    /* Below this width a wide table stops being readable, so each row becomes its own
       card: the label comes from the cell's data-label, and nothing is cut off sideways. */
    @media (max-width: 700px) {
      .table-card {
        overflow-x: visible;
      }

      .campaigns-table {
        thead {
          display: none;
        }

        tbody,
        tr,
        td {
          display: block;
          width: auto;
        }

        tr.campaign-row {
          border: 1px solid var(--border-color);
          border-radius: var(--border-radius-md, 10px);
          margin-bottom: 0.75rem;
          padding: 0.5rem 0.75rem;
          background: var(--bg-surface);
        }

        td {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          border-bottom: 0;
          padding: 0.4rem 0;
          white-space: normal;
          text-align: start;

          &::before {
            content: attr(data-label);
            color: var(--text-muted);
            font-weight: 600;
            flex: 0 0 auto;
          }
        }

        td.col-name {
          position: static;
          min-width: 0;
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 0.6rem;
          margin-bottom: 0.35rem;

          &::before {
            content: none;
          }
        }
      }
    }
`]
})
export class CampaignsFeatureComponent implements OnInit {
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  /** The empty list is a dead end without this: the only way to get campaigns is an ad account. */
  goToIntegrations(): void {
    this.router.navigate(['/accounts']);
  }

  /** Provider status words (ENABLED, PAUSED...) shown in Arabic; an unknown value stays as the provider sent it. */
  statusLabel(status: string | null | undefined): string {
    const map: Record<string, string> = {
      ENABLED: 'campaigns.status_enabled',
      ACTIVE: 'campaigns.status_active',
      PAUSED: 'campaigns.status_paused',
      DISABLED: 'campaigns.status_disabled',
      REMOVED: 'campaigns.status_removed',
      ARCHIVED: 'campaigns.status_archived',
      DRAFT: 'campaigns.status_draft',
      PENDING: 'campaigns.status_pending',
    };
    const key = status ? map[status.toUpperCase()] : undefined;
    return key ? this.i18n.t(key) : (status ?? '');
  }
  private readonly http = inject(HttpClient);

  readonly campaigns = signal<CampaignListItem[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly loadError = signal<string | null>(null);
  readonly selectedCampaign = signal<CampaignListItem | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  searchQuery = '';
  selectedProvider = '';
  selectedStatus = '';

  /** True while the first answer is taking long enough that the wait needs a reason on screen. */
  readonly slowLoading = signal(false);
  private slowTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.loadCampaigns();
  }

  loadCampaigns(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.slowLoading.set(false);
    if (this.slowTimer) clearTimeout(this.slowTimer);
    // The free Render instance sleeps; a first answer can take ~20s. Say so instead
    // of leaving a silent spinner, and stop waiting instead of loading forever.
    this.slowTimer = setTimeout(() => this.slowLoading.set(true), 6000);

    let url = `/api/v1/analytics/campaigns?per_page=50`;
    if (this.searchQuery.trim()) {
      url += `&search=${encodeURIComponent(this.searchQuery.trim())}`;
    }
    if (this.selectedProvider) {
      url += `&provider=${this.selectedProvider}`;
    }
    if (this.selectedStatus) {
      url += `&status=${this.selectedStatus}`;
    }

    this.http.get<{ data: CampaignListItem[] }>(url).pipe(timeout(30000)).subscribe({
      next: (res) => {
        if (this.slowTimer) clearTimeout(this.slowTimer);
        this.slowLoading.set(false);
        this.isLoading.set(false);
        this.campaigns.set(res.data || []);
      },
      error: (err) => {
        if (this.slowTimer) clearTimeout(this.slowTimer);
        this.slowLoading.set(false);
        this.isLoading.set(false);
        this.campaigns.set([]);
        this.loadError.set(
          err?.name === 'TimeoutError'
            ? this.i18n.t('campaigns.server_took_too_long')
            : (err?.error?.message || err?.error?.error?.message || this.i18n.t('campaigns.the_server_could_not_return')),
        );
      }
    });
  }

  openDetails(camp: CampaignListItem): void {
    this.selectedCampaign.set(camp);
    this.isModalOpen.set(true);
  }
}
