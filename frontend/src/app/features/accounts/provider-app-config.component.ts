import './accounts-dict';
import { apiUrl } from '../../core/interceptors/api-base';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { Component, inject, input, model, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { BadgeComponent, BadgeVariant } from '../../shared/components/badge/badge.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

export type ProviderId = 'meta' | 'google' | 'tiktok' | 'snapchat' | 'taboola' | 'pinterest' | 'reddit' | 'spotify' | 'microsoft' | 'linkedin' | 'apple' | 'amazon' | 'x';

export interface ProviderConfigDto {
  id?: number;
  provider: ProviderId;
  app_id: string | null;
  has_secret: boolean;
  masked_secret: string | null;
  oauth_callback_url?: string | null;
  project_id: string | null;
  access_level: string | null;
  has_developer_token: boolean;
  masked_developer_token: string | null;
  redirect_uri: string | null;
  api_version: string | null;
  region?: string | null;
  is_enabled: boolean;
  test_status: string;
  test_error: string | null;
  last_tested_at: string | null;
}

export function createDefaultConfig(provider: ProviderId): ProviderConfigDto {
  return {
    provider,
    app_id: '',
    has_secret: false,
    masked_secret: null,
    project_id: null,
    access_level: null,
    has_developer_token: false,
    masked_developer_token: null,
    redirect_uri: null,
    api_version: null,
    is_enabled: true,
    test_status: 'untested',
    test_error: null,
    last_tested_at: null,
  };
}

/**
 * Step 1 of the unified integration journey: the platform's own developer app
 * credentials for one ad provider. Admin-only (manage-developers): the backend
 * enforces the same permission on /api/v1/admin/developer-configs.
 *
 * These credentials identify THIS platform's app at the provider. They never
 * hold customer data: ad data always comes from the OAuth-connected account in
 * Step 2. Secrets are write-only here; the API returns them masked.
 */
@Component({
  selector: 'app-provider-app-config',
  standalone: true,
  imports: [TPipe, CommonModule, FormsModule, ButtonComponent, BadgeComponent, IconComponent],
  template: `
    @if (config(); as cfg) {
      <details class="app-setup" [attr.open]="(configStatus() !== 'loaded' || !isComplete(cfg)) ? '' : null" [attr.data-provider]="cfg.provider">
        <summary>
          <span class="step-label">{{ 'accounts.step_1_platform_app_setup_2' | t }}</span>
          <app-badge [variant]="badgeVariant(cfg)">{{ badgeText(cfg) }}</app-badge>
        </summary>

        <p class="setup-explainer">
          {{ 'accounts.one_setup_per_platform_for' | t }}
          {{ 'accounts.report_access_comes_from_step' | t:{p0: (providerName)} }}
        </p>

        @if (cfg.provider !== 'taboola' && cfg.provider !== 'apple') {
        <div class="form-group">
          <label class="form-label">{{ 'accounts.redirect_uri_to_register_in' | t:{p0: (providerName)} }}</label>
          <div class="url-copy-box">
            <input type="text" readonly [value]="redirectUri" class="form-input mono" />
            <app-button variant="outline" size="sm" (clicked)="copyRedirectUri()">
              <app-icon name="copy" [size]="14"></app-icon>
              <span>{{ copiedUri() ? ('accounts.copied' | t) : ('accounts.copy' | t) }}</span>
            </app-button>
          </div>
          <span class="field-hint">{{ 'accounts.callback_used_by_this_deployment' | t }}</span>
        </div>

        }
        @if (message()) {
          <div [class]="'inline-feedback ' + messageType()">{{ message() }}</div>
        }

        <div class="form-group">
          <label class="form-label" [for]="cfg.provider + 'AppId'">{{ idLabel }}</label>
          <input
            [id]="cfg.provider + 'AppId'"
            type="text"
            class="form-input"
            [(ngModel)]="appIdInput"
            [placeholder]="idPlaceholder"
          />
        </div>

        <div class="form-group">
          <label class="form-label" [for]="cfg.provider + 'Secret'">
            {{ secretLabel }}
            @if (cfg.has_secret) {
              <span class="secure-tag">{{ 'accounts.saved_encrypted' | t:{p0: (cfg.masked_secret)} }}</span>
            }
          </label>
          <div class="password-wrapper">
            <input
              [id]="cfg.provider + 'Secret'"
              [type]="showSecret() ? 'text' : 'password'"
              class="form-input"
              [(ngModel)]="secretInput"
              [placeholder]="cfg.has_secret ? ('accounts.enter_new_secret_to_rotate' | t) : ('accounts.enter' | t) + secretLabel"
            />
            <button type="button" class="toggle-pwd" [attr.aria-label]="'accounts.toggle_new_secret_visibility' | t" (click)="showSecret.update(v => !v)">
              <app-icon [name]="showSecret() ? 'eye-off' : 'eye'" [size]="15"></app-icon>
            </button>
          </div>
        </div>

        @if (cfg.provider === 'google') {
          <!-- Google moved Google Ads API access to the Cloud project on 10 September 2026: the project and
               its access level now identify the app, and the developer token no longer decides access. -->
          <div class="form-group">
            <label class="form-label" for="googleProjectId">{{ 'accounts.google_cloud_project' | t }}</label>
            <input id="googleProjectId" type="text" class="form-input mono" [(ngModel)]="projectInput"
                   [placeholder]="'accounts.google_cloud_project_placeholder' | t" />
            <span class="field-hint">{{ 'accounts.google_cloud_project_hint' | t }}</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="googleAccessLevel">{{ 'accounts.google_access_level' | t }}</label>
            <select id="googleAccessLevel" class="form-input" [(ngModel)]="accessInput">
              <option value="">{{ 'accounts.google_access_level_none' | t }}</option>
              <option value="test">{{ 'accounts.google_access_test' | t }}</option>
              <option value="explorer">{{ 'accounts.google_access_explorer' | t }}</option>
              <option value="basic">{{ 'accounts.google_access_basic' | t }}</option>
              <option value="standard">{{ 'accounts.google_access_standard' | t }}</option>
            </select>
            <span class="field-hint">{{ 'accounts.google_access_level_hint' | t }}</span>
          </div>
        }

        @if (['google', 'microsoft'].includes(cfg.provider)) {
          <div class="form-group">
            <label class="form-label" for="googleDevToken">
              {{ (cfg.provider === 'google' ? 'accounts.google_legacy_developer_token' : 'accounts.developer_token') | t }}
              @if (cfg.has_developer_token) {
                <span class="secure-tag">{{ 'accounts.saved_encrypted' | t:{p0: (cfg.masked_developer_token)} }}</span>
              }
            </label>
            <div class="password-wrapper">
              <input
                id="googleDevToken"
                [type]="showToken() ? 'text' : 'password'"
                class="form-input"
                [(ngModel)]="tokenInput"
                [placeholder]="cfg.has_developer_token ? ('accounts.enter_new_token_to_rotate' | t) : ('accounts.enter_developer_token' | t)"
              />
              <button type="button" class="toggle-pwd" [attr.aria-label]="'accounts.toggle_new_token_visibility' | t" (click)="showToken.update(v => !v)">
                <app-icon [name]="showToken() ? 'eye-off' : 'eye'" [size]="15"></app-icon>
              </button>
            </div>
          </div>
        }

        @if (cfg.provider === 'amazon') {
          <label class="form-label" for="amazonRegion">{{ 'accounts.amazon_profile_region' | t }}</label>
          <select id="amazonRegion" class="form-input" [(ngModel)]="regionInput"><option value="">{{ 'accounts.choose_region' | t }}</option><option value="NA">{{ 'accounts.north_america' | t }}</option><option value="EU">{{ 'accounts.europe_middle_east_including_egypt' | t }}</option><option value="FE">{{ 'accounts.far_east' | t }}</option></select>
          <p class="field-hint">{{ 'accounts.one_configured_region_per_app' | t }}</p>
        }
        @if (cfg.provider === 'linkedin') {
          <div class="form-group">
            <label class="form-label" for="linkedinVersion">{{ 'accounts.linkedin_api_version_yyyymm' | t }}</label>
            <input id="linkedinVersion" type="text" class="form-input" [(ngModel)]="versionInput" [placeholder]="'accounts.supported_yyyymm_version_e_g' | t" />
            <span class="field-hint">{{ 'accounts.verify_the_version_is_currently' | t }}</span>
          </div>
        }
        <div class="card-actions">
          <app-button variant="primary" size="sm" [loading]="saving()" [disabled]="configStatus() !== 'loaded'" (clicked)="save()">
            {{ 'accounts.save_app' | t:{p0: providerName} }}
          </app-button>
          <app-button variant="outline" size="sm" [loading]="testing()" [disabled]="!cfg.app_id || !cfg.has_secret" (clicked)="test()">
            <app-icon name="sync" [size]="14"></app-icon>
            <span>{{ 'accounts.check_saved_fields' | t }}</span>
          </app-button>
        </div>
        @if (cfg.last_tested_at) {
          <span class="field-hint">{{ 'accounts.this_checks_saved_field_presence' | t }}</span>
          <span class="field-hint">{{ 'accounts.last_checked' | t:{p0: (cfg.last_tested_at | date:'medium')} }}</span>
        }
      </details>
    }
  `,
  styles: [`
    .app-setup {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 0.625rem 0.875rem;
      background: var(--bg-subtle);
    }
    .app-setup summary {
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      list-style: none;
      flex-wrap: wrap;
    }
    .app-setup summary::-webkit-details-marker { display: none; }
    .step-label { font-size: 0.8125rem; font-weight: 600; color: var(--text-main); }
    .setup-explainer {
      font-size: 0.75rem;
      color: var(--text-muted);
      margin: 0.625rem 0 0.25rem;
      line-height: 1.45;
    }
    .inline-feedback {
      margin-top: 0.5rem;
      padding: 0.5rem 0.75rem;
      border-radius: var(--radius-sm);
      font-size: 0.75rem;
      font-weight: 500;
    }
    .inline-feedback.success {
      background-color: var(--success-bg);
      color: var(--success-text);
      border: 1px solid rgba(16, 185, 129, 0.2);
    }
    .inline-feedback.error {
      background-color: var(--danger-bg);
      color: var(--danger-text);
      border: 1px solid rgba(239, 68, 68, 0.2);
    }
    .form-group { display: flex; flex-direction: column; margin-top: 0.75rem; }
    .form-label { font-size: 0.75rem; font-weight: 600; color: var(--text-main); margin-bottom: 0.3rem; }
    .form-input {
      width: 100%;
      min-width: 0;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-main);
      font-size: 0.8125rem;
      box-sizing: border-box;
    }
    .form-input:focus { outline: 2px solid var(--primary); outline-offset: 0; border-color: var(--primary); }
    .secure-tag { font-size: 0.7rem; color: var(--success); font-weight: 600; margin-inline-start: 0.4rem; }
    .password-wrapper { position: relative; display: flex; align-items: center; }
    .password-wrapper .form-input { padding-inline-end: 2.5rem; }
    .toggle-pwd {
      position: absolute;
      inset-inline-end: 0.75rem;
      color: var(--text-muted);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem;
      background: none;
      border: none;
      cursor: pointer;
    }
    .card-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.875rem;
      flex-wrap: wrap;
    }
    .field-hint { display: block; font-size: 0.7rem; color: var(--text-muted); margin-top: 0.5rem; }
    .url-copy-box { display: flex; gap: 0.5rem; align-items: center; }
    .url-copy-box .form-input.mono { font-family: monospace; font-size: 0.75rem; background: var(--bg-surface); }
  `]
})
export class ProviderAppConfigComponent {
  private readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);

  readonly provider = input.required<ProviderId>();
  readonly config = model.required<ProviderConfigDto>();
  // Parent fetch state: on 'error' the UI must say "unknown", never claim the
  // configuration is missing — an unreachable backend is not an empty config.
  readonly configStatus = input<'loading' | 'loaded' | 'error'>('loaded');

  appIdInput = '';
  secretInput = '';
  tokenInput = '';
  projectInput = '';
  accessInput = '';
  versionInput = '';

  readonly showSecret = signal<boolean>(false);
  readonly showToken = signal<boolean>(false);
  readonly saving = signal<boolean>(false);
  readonly testing = signal<boolean>(false);
  readonly message = signal<string | null>(null);
  readonly messageType = signal<'success' | 'error'>('success');

  /**
   * The provider must send the browser back to the API, which exchanges the code on the server.
   * This used to point at the app's /accounts page, which put the authorization code in the browser.
   */
  get redirectUri(): string {
    const fromServer = this.config()?.oauth_callback_url;
    if (fromServer) { return fromServer; }
    const resolved = apiUrl(`/api/v1/integrations/oauth/${this.provider()}/callback`);
    return resolved.startsWith('http') ? resolved : `${window.location.origin}${resolved}`;
  }
  readonly copiedUri = signal<boolean>(false);

  regionInput = '';
  private appIdLoaded = false;

  ngDoCheck(): void {
    // Keep the visible App ID in sync with the loaded config without
    // overwriting what the admin is typing after the first load.
    if (!this.appIdLoaded) {
      const cfg = this.config();
      if (cfg.app_id) {
        this.appIdInput = cfg.app_id;
        this.versionInput = cfg.api_version ?? '';
        this.regionInput = cfg.region ?? '';
        this.projectInput = cfg.project_id ?? '';
        this.accessInput = cfg.access_level ?? '';
        this.appIdLoaded = true;
      }
    }
  }

  get providerName(): string {
    switch (this.provider()) {
      case 'meta': return 'Meta';
      case 'google': return 'Google';
      case 'tiktok': return 'TikTok';
      case 'snapchat': return 'Snapchat';
      case 'x': return 'X Ads';
      case 'amazon': return 'Amazon Ads';
      case 'apple': return 'Apple Ads';
      case 'microsoft': return 'Microsoft Advertising';
      case 'linkedin': return 'LinkedIn';
      case 'spotify': return 'Spotify';
      case 'reddit': return 'Reddit';
      case 'pinterest': return 'Pinterest';
      case 'taboola': return 'Taboola';
    }
  }

  get idLabel(): string {
    return this.provider()==='x'?this.i18n.t('accounts.consumer_api_key'):(this.provider() === 'google' || this.provider() === 'snapchat' ? this.i18n.t('accounts.client_id') : this.i18n.t('accounts.app_id'));
  }

  get idPlaceholder(): string {
    switch (this.provider()) {
      case 'meta': return this.i18n.t('accounts.e_g_123456789012345');
      case 'google': return this.i18n.t('accounts.e_g_12345_abc_apps');
      case 'tiktok': return this.i18n.t('accounts.e_g_6900000000000000000');
      case 'snapchat': return this.i18n.t('accounts.oauth_app_client_id');
      case 'x': return this.i18n.t('accounts.x_consumer_api_key_oauth1');
      case 'amazon': return this.i18n.t('accounts.login_with_amazon_client_id');
      case 'apple': return this.i18n.t('accounts.apple_client_id');
      case 'microsoft': return this.i18n.t('accounts.microsoft_entra_client_id');
      case 'linkedin': return this.i18n.t('accounts.linkedin_client_id');
      case 'spotify': return this.i18n.t('accounts.spotify_client_id');
      case 'reddit': return this.i18n.t('accounts.reddit_app_id');
      case 'pinterest': return this.i18n.t('accounts.pinterest_app_id');
      case 'taboola': return this.i18n.t('accounts.taboola_api_client_id');
    }
  }

  get secretLabel(): string {
    if (this.provider() === 'x') return this.i18n.t('accounts.consumer_api_secret_oauth1');
    if (this.provider() === 'apple') return this.i18n.t('accounts.pre_signed_es256_client_secret');
    return this.provider() === 'google' || this.provider() === 'snapchat' ? this.i18n.t('accounts.client_secret') : this.i18n.t('accounts.app_secret');
  }

  isComplete(cfg: ProviderConfigDto): boolean {
    const base = !!cfg.app_id && cfg.has_secret;
    return ['google', 'microsoft'].includes(cfg.provider) ? base && cfg.has_developer_token : base;
  }

  badgeText(cfg: ProviderConfigDto): string {
    if (this.configStatus() === 'error') return this.i18n.t('accounts.status_unknown');
    if (this.configStatus() === 'loading') return this.i18n.t('accounts.checking');
    return this.isComplete(cfg) ? this.i18n.t('accounts.credentials_saved') : this.i18n.t('accounts.setup_needed');
  }

  badgeVariant(cfg: ProviderConfigDto): BadgeVariant {
    if (this.configStatus() !== 'loaded') return 'neutral';
    if (this.isComplete(cfg)) {
      return cfg.test_status === 'failed' ? 'warning' : 'success';
    }
    return 'warning';
  }

  copyRedirectUri(): void {
    navigator.clipboard.writeText(this.redirectUri);
    this.copiedUri.set(true);
    setTimeout(() => this.copiedUri.set(false), 3000);
  }

  save(): void {
    if (this.configStatus() !== 'loaded') return;
    const cfg = this.config();
    const payload: Record<string, any> = { app_id: this.appIdInput };
    if (cfg.provider === 'amazon') payload['region'] = this.regionInput || null;
    if (cfg.provider === 'linkedin') payload['api_version'] = this.versionInput;
    if (this.secretInput) payload['app_secret'] = this.secretInput;
    if (['google', 'microsoft'].includes(cfg.provider) && this.tokenInput) payload['developer_token'] = this.tokenInput;
    if (cfg.provider === 'google') {
      payload['project_id'] = this.projectInput || null;
      payload['access_level'] = this.accessInput || null;
    }

    this.saving.set(true);
    this.http.put<{ success: boolean; message: string; data: ProviderConfigDto }>(
      `/api/v1/admin/developer-configs/${cfg.provider}`, payload
    ).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.config.set(res.data);
        this.appIdInput = res.data.app_id ?? '';
        this.secretInput = '';
        this.tokenInput = '';
        this.flash(res.message || this.i18n.t('accounts.configuration_saved'), 'success');
      },
      error: (err) => {
        this.saving.set(false);
        this.flash(err.error?.error?.message || this.i18n.t('accounts.failed_to_save_configuration'), 'error');
      }
    });
  }

  test(): void {
    const cfg = this.config();
    this.testing.set(true);
    this.http.post<{ success: boolean; data: any }>(
      `/api/v1/admin/developer-configs/${cfg.provider}/test`, {}
    ).subscribe({
      next: (res) => {
        this.testing.set(false);
        this.config.update(c => ({
          ...c,
          test_status: res.data?.test_status ?? c.test_status,
          last_tested_at: res.data?.last_tested_at ?? c.last_tested_at,
        }));
        this.flash(res.data?.message || this.i18n.t('accounts.saved_fields_checked'), res.success ? 'success' : 'error');
      },
      error: (err) => {
        this.testing.set(false);
        this.config.update(c => ({ ...c, test_status: 'failed' }));
        this.flash(err.error?.error?.message || this.i18n.t('accounts.saved_field_check_failed'), 'error');
      }
    });
  }

  private flash(msg: string, type: 'success' | 'error'): void {
    this.message.set(msg);
    this.messageType.set(type);
    setTimeout(() => this.message.set(null), 5000);
  }
}
