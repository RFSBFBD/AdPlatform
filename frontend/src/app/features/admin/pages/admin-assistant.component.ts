import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { ADMIN_UI } from '../admin-ui';
import { AdminAssistantChatComponent } from '../assistant/admin-assistant.component';
import { AdminAssistantService, AssistantStatus } from '../assistant/assistant.service';

/**
 * The assistant's place in the console: the chat itself, plus the provider it is really using.
 *
 * The key and the model are set in one place only — AI Center (the "platform models" scope).
 * This page shows what the assistant resolver actually picked (an AI Center row, or the
 * environment as a temporary bootstrap) and points there, instead of keeping a second,
 * narrower form that could disagree with it.
 */
@Component({
  selector: 'app-admin-assistant',
  standalone: true,
  imports: [CommonModule, TPipe, AdminAssistantChatComponent],
  template: `
    <div class="stack">
      <div class="chat-slot" id="ai-assistant-slot">
        <app-admin-assistant-chat />
      </div>

      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.as_key' | t }}</h3>
          @if (status(); as st) {
            <span class="side">
              @if (st.configured) {
                <span class="small muted ltr">{{ st.provider }} · {{ st.model || '—' }}</span>
                <span class="pill" [class.info]="st.source === 'ai_center'" [class.warn]="st.source !== 'ai_center'">{{ (st.source === 'ai_center' ? 'adm.as_src_center' : 'adm.as_src_env') | t }}</span>
              } @else {
                <span class="pill off">{{ 'adm.as_no_key' | t }}</span>
              }
            </span>
          }
        </div>
        <p class="hint">{{ 'adm.as_key_in_ai_center' | t }}</p>
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .chat-slot { margin: 0; }
  `],
})
export class AdminAssistantPage implements OnInit {
  private readonly assistant = inject(AdminAssistantService);

  /** What the assistant resolver really uses: an AI Center platform row first, the environment only as bootstrap. */
  readonly status = signal<AssistantStatus | null>(null);

  ngOnInit(): void {
    this.assistant.status().subscribe({ next: (s) => this.status.set(s), error: () => undefined });
  }
}
