import './accounts-dict';
import { TPipe } from '../../core/i18n/t.pipe';
import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PROVIDER_GUIDES, ProviderGuide } from './provider-guides';

/**
 * Renders the official activation guide for one ad provider from the shared
 * PROVIDER_GUIDES data. Used on Connected Accounts and inside each Developer
 * API Hub credential card, so the steps/links live in exactly one place.
 */
@Component({
  selector: 'app-provider-setup-guide',
  standalone: true,
  imports: [TPipe, CommonModule],
  template: `
    @if (guide; as g) {
      <details class="setup-guide" [attr.data-guide]="g.id">
        <summary>{{ 'accounts.how_to_connect_official_steps' | t:{p0: (g.id === 'tiktok' ? 'TikTok' : (g.id | titlecase))} }}</summary>
        <p class="guide-state">{{ g.built ? ('accounts.connection_code_exists_in_this' | t) : ('accounts.not_built_in_this_platform' | t) }}</p>
        <p><a [href]="g.portalUrl" target="_blank" rel="noopener noreferrer">{{ 'accounts.open' | t:{p0: (g.portalLabel)} }}</a></p>
        <ol>@for (st of g.steps; track st) { <li>{{ st | t }}</li> }</ol>
        <p>{{ 'accounts.developer_app_creation_and_credential' | t }}</p>
        <strong>{{ 'accounts.you_need' | t }}</strong>
        <ul>@for (n of g.needs; track n) { <li>{{ n | t }}</li> }</ul>
        <strong>{{ 'accounts.limits' | t }}</strong>
        <ul>@for (l of g.limits; track l) { <li>{{ l | t }}</li> }</ul>
        <div class="guide-links">@for (d of g.docs; track d.url) { <a [href]="d.url" target="_blank" rel="noopener noreferrer">{{ d.label | t }}</a> }</div>
      </details>
    }
  `,
  styles: [`
    .setup-guide { margin-top: 0.75rem; font-size: 0.8125rem; color: var(--text-muted, #64748b); }
    .setup-guide summary { cursor: pointer; font-weight: 600; color: var(--text-main); }
    .setup-guide ol, .setup-guide ul { margin: 0.375rem 0 0.5rem 1.125rem; padding: 0; }
    .setup-guide li { margin-bottom: 0.25rem; }
    .setup-guide a { color: var(--primary); text-decoration: underline; }
    .guide-links { display: flex; flex-direction: column; gap: 0.25rem; margin-top: 0.375rem; }
    .guide-state { font-style: italic; }
  `]
})
export class ProviderSetupGuideComponent {
  @Input({ required: true }) providerId!: string;

  get guide(): ProviderGuide | undefined {
    return PROVIDER_GUIDES[this.providerId as ProviderGuide['id']];
  }
}
