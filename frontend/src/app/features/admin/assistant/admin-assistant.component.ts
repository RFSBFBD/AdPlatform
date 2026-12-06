import { AfterViewChecked, Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AdminAssistantService, AssistantConversation, AssistantMessage, AssistantStatus } from './assistant.service';
import { ASSISTANT_AR, ASSISTANT_EN } from './assistant.dict';

/**
 * The owner's assistant page inside the admin console.
 *
 * Saved conversations on the side, the thread in the middle, one composer.
 * Every call goes through the platform-assistant endpoints, which answer 404 to
 * anyone who is not the platform owner. The assistant reads; it never writes.
 */
@Component({
  selector: 'app-admin-assistant-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  template: `
    <section class="asst" dir="auto">
      <aside class="side">
        <div class="side-head">
          <span class="side-title">{{ 'asst.conversations' | t }}</span>
          <button type="button" class="ghost" (click)="newChat()" [disabled]="busy()">+ {{ 'asst.new_chat' | t }}</button>
        </div>

        @if (conversations().length === 0) {
          <p class="side-empty">{{ 'asst.no_conversations' | t }}</p>
        }

        <ul class="conv-list">
          @for (c of conversations(); track c.id) {
            <li class="conv" [class.on]="c.id === activeId()">
              <button type="button" class="conv-open" (click)="open(c.id)">
                <span class="conv-title">{{ c.title }}</span>
                <span class="conv-preview">{{ c.preview }}</span>
              </button>
              <button
                type="button"
                class="conv-del"
                [attr.aria-label]="'asst.delete' | t"
                [attr.title]="'asst.delete' | t"
                (click)="remove(c.id, $event)"
              >×</button>
            </li>
          }
        </ul>
      </aside>

      <div class="main">
        <header class="bar">
          <div class="bar-text">
            <h2 class="bar-title">{{ 'asst.title' | t }}</h2>
            <p class="bar-sub">{{ 'asst.subtitle' | t }}</p>
          </div>
          <div class="bar-tags">
            <span class="tag ro">{{ 'asst.read_only' | t }}</span>
            @if (status(); as st) {
              @if (st.configured) {
                <span class="tag model" data-test="model-tag">{{ st.provider }}{{ st.model ? ' · ' + st.model : '' }}</span>
              }
            }
            <button type="button" class="ghost" (click)="i18n.toggle()">{{ i18n.lang() === 'ar' ? 'EN' : 'ع' }}</button>
          </div>
        </header>

        @if (status() && !status()!.configured) {
          <div class="notice" data-test="not-configured">
            <strong>{{ 'asst.not_configured' | t }}</strong>
            <span>{{ 'asst.not_configured_body' | t }}</span>
          </div>
        }

        @if (error(); as err) {
          <div class="err" role="alert" data-test="error">
            <strong>{{ 'asst.error' | t }}:</strong> <span>{{ err }}</span>
          </div>
        }

        <div class="scroll" #scroll role="log" aria-live="polite">
          @if (messages().length === 0) {
            <div class="empty">
              <h3>{{ 'asst.empty_title' | t }}</h3>
              <p>{{ 'asst.empty_body' | t }}</p>
              <div class="chips">
                @for (s of suggestions; track s) {
                  <button type="button" class="chip" (click)="useSuggestion(s)">{{ s | t }}</button>
                }
              </div>
            </div>
          }

          @for (m of messages(); track m.id) {
            <article class="msg" [class.me]="m.role === 'user'" [attr.data-test]="'msg-' + m.role">
              <div class="who">{{ (m.role === 'user' ? 'asst.you' : 'asst.assistant') | t }}</div>
              <div class="bubble">{{ m.content }}</div>
              @if (m.role === 'assistant' && m.tools.length > 0) {
                <div class="tools" data-test="tools">
                  <span class="tools-label">{{ 'asst.tools_used' | t }}:</span>
                  @for (tool of m.tools; track tool) { <code class="tool">{{ tool }}</code> }
                </div>
              }
            </article>
          }

          @if (busy()) {
            <article class="msg" data-test="pending">
              <div class="who">{{ 'asst.assistant' | t }}</div>
              <div class="bubble typing"><i></i><i></i><i></i><span class="sr">{{ 'asst.sending' | t }}</span></div>
            </article>
          }
        </div>

        <form class="composer" (ngSubmit)="send()">
          <textarea
            name="draft"
            [(ngModel)]="draft"
            [placeholder]="'asst.placeholder' | t"
            rows="2"
            [disabled]="busy() || loading()"
            (keydown.enter)="onEnter($event)"
            data-test="composer"
          ></textarea>
          <button type="submit" class="send" [disabled]="busy() || loading() || !draft.trim()" data-test="send">
            {{ busy() ? ('asst.sending' | t) : ('asst.send' | t) }}
          </button>
        </form>
      </div>
    </section>
  `,
  styles: [`
    .asst { display: grid; grid-template-columns: 268px 1fr; gap: 16px; height: calc(100vh - 232px); min-height: 520px; }
    .side { display: flex; flex-direction: column; background: #fff; border: 1px solid var(--border-subtle, #e4e7ec); border-radius: 16px; overflow: hidden; }
    .side-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 12px 10px; border-bottom: 1px solid var(--border-subtle, #e4e7ec); }
    .side-title { font-weight: 700; font-size: 13px; color: #4a0e27; }
    .side-empty { margin: 12px; font-size: 12px; color: #667085; line-height: 1.7; }
    .conv-list { list-style: none; margin: 0; padding: 6px; overflow-y: auto; display: grid; gap: 4px; }
    .conv { display: flex; align-items: stretch; border-radius: 10px; }
    .conv:hover { background: #faf7f4; }
    .conv.on { background: #f6e9dc; }
    .conv-open { flex: 1; min-width: 0; text-align: start; background: transparent; border: 0; padding: 8px 10px; cursor: pointer; display: grid; gap: 2px; }
    .conv-title { font-size: 12.5px; font-weight: 600; color: #1d2939; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .conv-preview { font-size: 11px; color: #667085; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .conv-del { background: transparent; border: 0; color: #98a2b3; cursor: pointer; padding: 0 10px; font-size: 16px; line-height: 1; }
    .conv-del:hover { color: #b42318; }

    .main { display: flex; flex-direction: column; background: #fff; border: 1px solid var(--border-subtle, #e4e7ec); border-radius: 16px; overflow: hidden; }
    .bar { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--border-subtle, #e4e7ec); background: linear-gradient(180deg, #fdfbf9, #fff); }
    .bar-title { margin: 0; font-size: 16px; font-weight: 800; color: #4a0e27; }
    .bar-sub { margin: 4px 0 0; font-size: 11.5px; line-height: 1.7; color: #667085; max-width: 70ch; }
    .bar-tags { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .tag { font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 999px; white-space: nowrap; }
    .tag.ro { background: #f6e9dc; color: #4a0e27; border: 1px solid #e9b44c; }
    .tag.model { background: #fff; color: #475467; border: 1px solid #e4e7ec; }

    .notice { margin: 12px 16px 0; padding: 10px 12px; border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 12px; display: grid; gap: 3px; }
    .err { margin: 12px 16px 0; padding: 10px 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 12px; }

    .scroll { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; background: #fcfbfa; }
    .empty { margin: auto; max-width: 560px; text-align: center; display: grid; gap: 10px; }
    .empty h3 { margin: 0; font-size: 17px; color: #4a0e27; }
    .empty p { margin: 0; font-size: 12.5px; line-height: 1.9; color: #475467; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 6px; }
    .chip { background: #fff; border: 1px solid #e9b44c; color: #4a0e27; border-radius: 999px; padding: 7px 12px; font-size: 12px; cursor: pointer; }
    .chip:hover { background: #f6e9dc; }

    .msg { display: grid; gap: 4px; max-width: 78%; }
    .msg.me { align-self: flex-end; text-align: end; }
    .who { font-size: 10.5px; font-weight: 700; color: #98a2b3; }
    .bubble { padding: 10px 13px; border-radius: 14px; font-size: 13px; line-height: 1.9; white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid #e4e7ec; color: #1d2939; }
    .msg.me .bubble { background: #4a0e27; border-color: #4a0e27; color: #fff; }
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 10.5px; color: #667085; }
    .tools-label { font-weight: 700; }
    .tool { background: #f6e9dc; border: 1px solid #efd9bf; color: #4a0e27; border-radius: 6px; padding: 1px 6px; font-size: 10.5px; }
    .typing { display: flex; align-items: center; gap: 4px; }
    .typing i { width: 6px; height: 6px; border-radius: 50%; background: #c9a227; display: inline-block; animation: b 1s infinite ease-in-out; }
    .typing i:nth-child(2) { animation-delay: .15s; }
    .typing i:nth-child(3) { animation-delay: .3s; }
    @keyframes b { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }

    .composer { display: flex; gap: 8px; align-items: flex-end; padding: 12px 16px; border-top: 1px solid var(--border-subtle, #e4e7ec); background: #fff; }
    .composer textarea { flex: 1; resize: none; border: 1px solid #e4e7ec; border-radius: 12px; padding: 10px 12px; font: inherit; font-size: 13px; line-height: 1.7; outline: none; }
    .composer textarea:focus { border-color: #e9b44c; box-shadow: 0 0 0 3px rgba(233, 180, 76, .18); }
    .send { background: #4a0e27; color: #fff; border: 0; border-radius: 12px; padding: 11px 18px; font-weight: 700; font-size: 13px; cursor: pointer; }
    .send:disabled { opacity: .5; cursor: not-allowed; }
    .ghost { background: transparent; border: 1px solid #e4e7ec; border-radius: 9px; padding: 5px 10px; font-size: 11.5px; color: #475467; cursor: pointer; }
    .ghost:hover { border-color: #e9b44c; color: #4a0e27; }

    @media (max-width: 900px) {
      .asst { grid-template-columns: 1fr; height: auto; }
      .side { max-height: 220px; }
      .scroll { min-height: 380px; }
      .msg { max-width: 92%; }
    }
  `],
})
export class AdminAssistantChatComponent implements OnInit, AfterViewChecked {
  private readonly api = inject(AdminAssistantService);
  readonly i18n = inject(I18nService);

  @ViewChild('scroll') private scrollRef?: ElementRef<HTMLElement>;

  readonly conversations = signal<AssistantConversation[]>([]);
  readonly messages = signal<AssistantMessage[]>([]);
  readonly status = signal<AssistantStatus | null>(null);
  readonly activeId = signal<number | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  draft = '';

  /** Wait before the single status retry. Tests set it to 0. */
  statusRetryDelayMs = 2500;

  readonly suggestions = ['asst.suggest_1', 'asst.suggest_2', 'asst.suggest_3', 'asst.suggest_4'];

  private shouldScroll = false;

  constructor() {
    this.i18n.addDict(ASSISTANT_AR, ASSISTANT_EN);
  }

  ngOnInit(): void {
    this.loadStatus();
    this.loadConversations();
  }

  /**
   * The status call decides the "no provider yet" notice. A cold backend can drop the
   * first call, which would leave the page looking ready and then fail on the first
   * send, so it retries once before giving up.
   */
  loadStatus(attempt = 0): void {
    this.api.status().subscribe({
      next: (s) => this.status.set(s),
      error: () => {
        if (attempt < 1) {
          setTimeout(() => this.loadStatus(attempt + 1), this.statusRetryDelayMs);
        } else {
          this.status.set(null);
        }
      },
    });
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.shouldScroll = false;
      const el = this.scrollRef?.nativeElement;
      if (el) { el.scrollTop = el.scrollHeight; }
    }
  }

  loadConversations(): void {
    this.api.list().subscribe({
      next: (list) => this.conversations.set(list),
      error: () => this.conversations.set([]),
    });
  }

  newChat(): void {
    if (this.busy()) { return; }
    this.activeId.set(null);
    this.messages.set([]);
    this.error.set(null);
  }

  open(id: number): void {
    if (this.busy() || this.activeId() === id) { return; }
    this.loading.set(true);
    this.error.set(null);
    this.api.get(id).subscribe({
      next: (detail) => {
        this.activeId.set(id);
        this.messages.set(detail.messages);
        this.loading.set(false);
        this.shouldScroll = true;
      },
      error: () => {
        this.loading.set(false);
        this.error.set('تعذّر تحميل المحادثة.');
      },
    });
  }

  useSuggestion(key: string): void {
    this.draft = this.i18n.t(key);
  }

  onEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.shiftKey) { return; }
    event.preventDefault();
    this.send();
  }

  send(): void {
    const text = this.draft.trim();
    if (!text || this.busy()) { return; }

    this.error.set(null);
    this.busy.set(true);

    const ask = (id: number) => {
      // The question shows immediately, then the answer replaces the typing bubble.
      const pending: AssistantMessage = { id: -Date.now(), role: 'user', content: text, tools: [], created_at: null };
      this.messages.update((m) => [...m, pending]);
      this.draft = '';
      this.shouldScroll = true;

      this.api.send(id, text).subscribe({
        next: (res) => {
          this.messages.update((m) => [...m, res.message]);
          this.busy.set(false);
          this.shouldScroll = true;
          this.loadConversations();
        },
        error: (err) => {
          this.messages.update((m) => m.filter((x) => x.id !== pending.id));
          this.draft = text;
          this.busy.set(false);
          this.error.set(err?.error?.error?.message ?? 'تعذّر إرسال الرسالة.');
        },
      });
    };

    const current = this.activeId();
    if (current !== null) {
      ask(current);
      return;
    }

    this.api.create().subscribe({
      next: (created) => {
        this.activeId.set(created.id);
        ask(created.id);
      },
      error: () => {
        this.busy.set(false);
        this.error.set('تعذّر بدء محادثة جديدة.');
      },
    });
  }

  remove(id: number, event: Event): void {
    event.stopPropagation();
    if (!confirm(this.i18n.t('asst.delete_confirm'))) { return; }
    this.api.remove(id).subscribe({
      next: () => {
        this.conversations.update((list) => list.filter((c) => c.id !== id));
        if (this.activeId() === id) {
          this.activeId.set(null);
          this.messages.set([]);
        }
      },
      error: () => this.error.set('تعذّر حذف المحادثة.'),
    });
  }
}
