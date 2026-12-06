import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, AiStatus } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';
import { AdminAssistantChatComponent } from '../assistant/admin-assistant.component';

/**
 * The assistant's place in the console: the AI provider key that the platform uses, and the
 * area the assistant/chat component mounts into. The chat itself is a separate component
 * (built by the assistant workstream) and is not part of this page.
 */
@Component({
  selector: 'app-admin-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe, AdminAssistantChatComponent],
  template: `
    <div class="stack">
      <div class="chat-slot" id="ai-assistant-slot">
        <app-admin-assistant-chat />
      </div>

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.as_key' | t }}</h3>
          @if (aiStatus(); as st) {
            @if (st.configured) {
              <span class="small muted ltr">{{ st.provider }} · {{ st.model || '—' }}</span>
            }
          }
        </div>
        <p class="hint">{{ 'adm.as_key_hint' | t }} {{ 'adm.as_more_providers' | t }}</p>

        <div class="form-grid">
          <label class="field"><span>{{ 'adm.as_provider' | t }}</span>
            <select [(ngModel)]="provider">
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Gemini</option>
            </select>
          </label>
          <label class="field"><span>{{ 'adm.as_api_key' | t }}</span>
            <input type="password" [(ngModel)]="apiKey" autocomplete="off" [placeholder]="'adm.as_api_key_ph' | t" />
          </label>
          <label class="field"><span>{{ 'adm.as_model' | t }}</span>
            <input type="text" [(ngModel)]="model" dir="ltr" [placeholder]="'adm.as_model_ph' | t" />
          </label>
          <button type="button" class="btn primary" [disabled]="busy() || !apiKey" (click)="saveKey()">
            {{ busy() ? ('adm.wa_saving' | t) : ('adm.as_save_test' | t) }}
          </button>
        </div>
        @if (msg()) { <p class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</p> }
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .chat-slot { margin: 0; }
  `],
})
export class AdminAssistantPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly aiStatus = signal<AiStatus | null>(null);
  readonly busy = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);

  provider = 'openai';
  apiKey = '';
  model = '';

  ngOnInit(): void {
    this.api.aiStatus().subscribe({ next: (s) => this.aiStatus.set(s), error: () => undefined });
  }

  saveKey(): void {
    if (!this.apiKey) return;
    this.busy.set(true);
    this.msg.set('');
    this.api.saveAiKey(this.provider, this.apiKey, this.model).subscribe({
      next: () => {
        this.api.testAiKey(this.provider).subscribe({
          next: (res) => {
            this.busy.set(false);
            this.bad.set(false);
            const ms = res.result?.latency_ms ? ` (${res.result.latency_ms}ms)` : '';
            this.msg.set(this.i18n.t('adm.as_key_saved') + ms);
            this.apiKey = '';
            this.api.aiStatus().subscribe({ next: (s) => this.aiStatus.set(s), error: () => undefined });
          },
          error: (err) => {
            this.busy.set(false);
            this.bad.set(true);
            this.msg.set(err?.error?.message || this.i18n.t('adm.as_key_rejected'));
          },
        });
      },
      error: (err) => {
        this.busy.set(false);
        this.bad.set(true);
        this.msg.set(err?.error?.message || this.i18n.t('adm.err_save'));
      },
    });
  }
}
