import { Component, Input, OnChanges, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';

export interface Suggestion {
  kind: 'data' | 'budget' | 'or';
  platform: string | null;
  severity: 'info' | 'attention' | 'scenario';
  title: string;
  text: string;
  evidence: { source: 'pulled_data' | 'or_result'; field: string; value: string }[];
  mode: 'suggestion_only';
  ai_rank?: number;
  ai_note?: string;
}

export interface SuggestionMode {
  requested: boolean;
  result: 'deterministic' | 'deterministic_fallback' | 'ai_ordered';
  reason: string | null;
  snapshot_id: string;
}

export const MODE_LABEL: Record<SuggestionMode['result'], string> = {
  deterministic: 'الوضع: قواعد فقط (بلا ذكاء اصطناعي)',
  deterministic_fallback: 'الوضع: قواعد فقط. طُلب الذكاء الاصطناعي ولم يُستخدم',
  ai_ordered: 'الوضع: الذكاء الاصطناعي رتّب القائمة فقط واختار ملاحظة ثابتة لكل بند. كل الصياغة والأرقام من القواعد',
};

/**
 * Shows the rule-based suggestions that arrived in the SAME server response as the OR result on screen (one snapshot).
 * The optional AI step is sent that snapshot_id; the server refuses (409) if the data or result changed, and nothing is shown for it.
 */
@Component({
  selector: 'app-suggestions',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sug" role="region" aria-label="الاقتراحات">
      <strong>الاقتراحات (للقراءة فقط)</strong>
      <p class="sug-note">مبنية فقط على البيانات المسحوبة ونتيجة بحوث العمليات أعلاه، في نفس لقطة الخادم. لا يُطبَّق شيء على أي حملة أو ميزانية.</p>
      <p class="sug-mode" data-testid="sug-mode">{{ modeText() }}. اللقطة {{ snapshotId }}</p>
      @if (state() === 'idle') {
        <button type="button" class="sug-ai" (click)="explainWithAi()">ترتيب بالذكاء الاصطناعي</button>
        <span class="sug-note">يرسل عناوين الاقتراحات فقط (بلا مفاتيح ولا معرّفات حسابات ولا مبالغ) إلى مزوّد الذكاء الاصطناعي الذي ضبطته. يستطيع فقط إعادة ترتيب القائمة واختيار ملاحظة ثابتة. لا يكتب نصاً ولا يغيّر أرقاماً. اختياري.</span>
      } @else if (state() === 'loading') {
        <p class="sug-note">جارٍ طلب ترتيب القائمة من الذكاء الاصطناعي...</p>
      } @else if (state() === 'changed') {
        <p class="sug-error" data-testid="sug-changed">تغيّرت البيانات أو النتيجة منذ هذه (مثلاً وصلت مزامنة). لم يُستخدم الذكاء الاصطناعي. أعد الحل للحصول على نتيجة جديدة.</p>
      } @else if (state() === 'error') {
        <p class="sug-error">فشل ترتيب الذكاء الاصطناعي. القائمة المبنية على القواعد أدناه كما هي.</p>
      }
      @if (shown().length === 0) {
        <p class="sug-note">لا اقتراحات: البيانات المسحوبة ونتيجة بحوث العمليات لا تثير شيئاً.</p>
      } @else {
        @for (s of shown(); track s.title) {
          <div class="sug-item" [attr.data-severity]="s.severity">
            <div class="sug-title">{{ s.title }} <span class="sug-tag">{{ s.severity === 'scenario' ? 'سيناريو، منحنى مفترض' : s.severity }}</span></div>
            <div>{{ s.text }}</div>
            @if (s.ai_note) { <div class="sug-ai-text"><span class="sug-tag">Fixed note, AI-selected</span> {{ s.ai_note }}</div> }
            <details>
              <summary>الدليل</summary>
              @for (e of s.evidence; track e.field) {
                <div class="sug-ev">{{ e.source === 'or_result' ? 'نتيجة بحوث العمليات' : 'البيانات المسحوبة' }}: {{ e.field }} = {{ e.value }}</div>
              }
            </details>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .sug { padding: 12px; margin: 12px 0; border-radius: 8px; background: rgba(99,102,241,.06); font-size: 13px; }
    .sug-note { color: #667085; margin: 4px 0; }
    .sug-mode { font-size: 12px; margin: 4px 0; }
    .sug-ai { border: 1px solid var(--brand-gold); background: transparent; border-radius: 8px; padding: .25rem .7rem; cursor: pointer; margin-right: 8px; }
    .sug-ai-text { margin-top: 4px; }
    .sug-error { color: #b42318; }
    .sug-item { border-top: 1px solid rgba(0,0,0,.08); padding: 8px 0; overflow-wrap: anywhere; }
    .sug-title { font-weight: 600; }
    .sug-tag { font-weight: 400; font-size: 11px; padding: 1px 6px; border-radius: 999px; background: #f2f4f7; margin-left: 6px; }
    .sug-ev { font-family: monospace; font-size: 12px; color: #475467; }
  `],
})
export class SuggestionsComponent implements OnChanges, OnDestroy {
  private readonly http = inject(HttpClient);
  /** Rule-based suggestions from the same response as the OR result. */
  @Input() items: Suggestion[] = [];
  @Input() snapshotId = '';
  /** The OR query string that produced this snapshot. */
  @Input() query = '';

  readonly state = signal<'idle' | 'loading' | 'changed' | 'error'>('idle');
  readonly shown = signal<Suggestion[]>([]);
  readonly mode = signal<SuggestionMode | null>(null);
  private sub = new Subscription();
  private seq = 0;

  modeText = () => { const m = this.mode(); return m ? (MODE_LABEL[m.result] ?? 'Mode: unknown') : MODE_LABEL.deterministic; };

  ngOnChanges(): void {
    // A new snapshot always resets to the rule-based list; an older AI answer can never apply to it.
    this.seq++;
    this.state.set('idle');
    this.mode.set(null);
    this.shown.set(this.items ?? []);
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); }

  explainWithAi(): void {
    const mine = ++this.seq;
    this.state.set('loading');
    const url = '/api/v1/analytics/suggestions?' + this.query + (this.query ? '&' : '') + 'ai=1&snapshot_id=' + encodeURIComponent(this.snapshotId);
    this.sub.add(this.http.get<{ success: boolean; data: { suggestions: Suggestion[]; mode?: SuggestionMode; grounding?: { snapshot_id?: string } } }>(url).subscribe({
      next: (res) => {
        if (mine !== this.seq) return;
        const okShape = res?.success && Array.isArray(res.data?.suggestions);
        // Apply only if the server confirms it worked on the snapshot on screen.
        if (!okShape || res.data.grounding?.snapshot_id !== this.snapshotId) { this.state.set('error'); return; }
        this.shown.set(res.data.suggestions);
        this.mode.set(res.data.mode ?? null);
        this.state.set('idle');
      },
      error: (err) => {
        if (mine !== this.seq) return;
        this.state.set(err?.status === 409 ? 'changed' : 'error');
      },
    }));
  }
}
