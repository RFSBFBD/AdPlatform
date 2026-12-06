import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, AiStatus } from '../admin.service';
import { ADMIN_UI } from '../admin-ui';
import { AdminAssistantChatComponent } from '../assistant/admin-assistant.component';

/**
 * The assistant's place in the console: the chat itself, plus the current provider status.
 *
 * The key and the model are set in one place only — AI Center (the "platform models" scope).
 * This page shows what is in use and points there, instead of keeping a second, narrower form
 * that could disagree with it.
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
          @if (aiStatus(); as st) {
            @if (st.configured) {
              <span class="small muted ltr">{{ st.provider }} · {{ st.model || '—' }}</span>
            } @else {
              <span class="pill warn">{{ 'adm.as_no_key' | t }}</span>
            }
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
  private readonly api = inject(AdminService);

  readonly aiStatus = signal<AiStatus | null>(null);

  ngOnInit(): void {
    this.loadStatus();
  }

  private loadStatus(): void {
    this.api.aiStatus().subscribe({ next: (s) => this.aiStatus.set(s), error: () => undefined });
  }
}
