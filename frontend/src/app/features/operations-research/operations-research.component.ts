import { SuggestionsComponent, Suggestion } from './suggestions.component';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

export interface ChannelAllocation {
  channel: string;
  display_name: string;
  current_spend: number;
  current_revenue: number;
  current_roas: number;
  optimal_spend: number;
  optimal_revenue: number;
  optimal_roas: number;
  delta_spend: number;
  delta_spend_percentage: number;
  delta_vs_baseline: number;
  delta_vs_baseline_percentage: number;
  lift_vs_baseline: number;
  marginal_roas_current: number;
  marginal_roas_optimal: number;
  action: 'SCALE_UP' | 'SCALE_DOWN' | 'MAINTAIN';
  model?: string;
  model_params?: Record<string, number>;
  baseline_spend_same_budget?: number;
  extrapolates_beyond_support?: boolean;
}

export interface DataQualityCheck { id: string; status: string; deduction: number; detail: string; }
export interface DataQualityChannel { score: number; level: string; checks: DataQualityCheck[]; rubric_version: string; }
export interface DataQualityBlock {
  window: { start: string; end: string; days: number };
  channels: Record<string, DataQualityChannel>;
  portfolio: { score: number | null; optimize_allowed: boolean; threshold: number; gate_reason: string | null };
}
export interface SensitivityBlock {
  status: string; perturbation_percent?: number; max_share_shift_pp?: number;
  stability?: 'stable' | 'moderately_sensitive' | 'highly_sensitive';
  thresholds_pp?: { stable_below: number; moderate_below: number };
  label?: string;
}
export interface StressChannel { channel: string; spend: number; expected: number; best: number; worst: number; u_source: string; u: number; }
export interface StressBlock { status: string; channels: StressChannel[]; label: string; }
export interface StructuredRecommendation {
  id: string; type: string;
  entity: { platform: string; campaign_id: number | null };
  severity: string;
  observed: { metric: string; value: number };
  baseline: { metric: string; value: number };
  scenario?: { metric: string; value: number };
  comparison_basis?: string;
  change_vs_actual_percent?: number | null;
  change_percent: number;
  model: { name: string; version: string };
  confidence: number | null;
  confidence_reason: string | null;
  stability: string;
  action: { type: string };
  title: string; description: string;
  evidence: Record<string, number>;
}
export interface ReproducibilityBlock { run_id: number; engine: string; engine_version: string; input_hash: string; created_at: string; archive_status?:string; snapshot_sha256?:string; }

export interface Recommendation {
  type: string;
  severity: string;
  title: string;
  description: string;
  projected_revenue_lift: number;
}

export interface FrontierPoint {
  budget: number;
  expected_revenue: number;
  blended_roas: number;
  is_current: boolean;
}

export interface OperationsResearchData {
  objective_preflight?: { status:string; reason:string; missing_inputs:string[]; limits:string; selection:{objective:string|null;outcome_basis:string|null}; source_limitations:{source_key:string;unverified_dimensions:string[]}[] };
  descriptive_reported_sources?: { groups: Record<string,{provider:string;currency:string;connected_ad_account_id:number;status:string;reason:string|null;platform_reported_conversions:number|null;platform_reported_conversion_value:number|null}>; note?:string };
  total_budget: number;
  current_total_revenue: number;
  current_blended_roas: number;
  optimal_total_revenue: number;
  optimal_blended_roas: number;
  revenue_gain_delta: number;
  roas_gain_delta: number;
  revenue_gain_percentage: number;
  equilibrium_lambda: number;
  channel_allocations: ChannelAllocation[];
  recommendations: Recommendation[];
  frontier_curve: FrontierPoint[];
  sensitivity_points: Record<string, { channel: string; display_name: string; curve: any[] }>;
  mathematical_model: string;
  status?: 'ok' | 'insufficient_data' | 'insufficient_data_quality' | 'infeasible' | 'constraints_required' | 'no_allocation' | 'mixed_currency' | 'currency_mismatch' | 'exceeds_user_cap';
  status_message?: string | null;
  warnings?: string[];
  comparison?: { observed_spend: number; observed_revenue_on_curve: number; reference_spend: number; baseline_revenue_same_spend: number; baseline_roas_same_spend: number; reallocation_gain: number; spend_change_vs_observed: number; revenue_change_vs_observed: number; definition: string };
  solver_certificate?: { budget_residual: number; budget_tolerance: number; stationarity_residual: number; stationarity_tolerance: number; within_bounds: boolean; scope: string };
  recommendation_certificate?: { verdict: 'certified' | 'certified_with_caveats' | 'not_certified'; checks: { id: string; status: string; detail: string }[]; caveats: string[]; engine: string; engine_version: string; run_id: number | null; note: string };
  data_sources?: string[];
  gates?: string[];
  run_id?: number;
  reproducibility?: ReproducibilityBlock;
  data_quality?: DataQualityBlock;
  sensitivity?: SensitivityBlock;
  stress?: StressBlock;
  robust_scenario?: any;
  target_scenario?: any;
  response_curve_charts?: any[];
  structured_recommendations?: StructuredRecommendation[];
  custom_scenario?: {status:string; reason?:string; spend?:number; modeled_conversion_value?:number; modeled_roas?:number|null; note?:string; channels?:{channel:string;spend:number;modeled_conversion_value:number;extrapolates_beyond_support:boolean}[]};
}

@Component({
  selector: 'app-operations-research-feature',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonComponent, IconComponent, SuggestionsComponent],
  template: `
    <div class="or-page">
      <!-- Header -->
      <div class="page-header">
        <div>
          <div class="header-badge-row">
            <h2 class="title">محسّن الميزانية (بحوث العمليات)</h2>
            <span class="math-badge">{{ curveMode() === 'fitted' ? 'حلّال حتمي على منحنيات مُلاءمة لبياناتك (سيناريو رصدي)' : 'حلّال حتمي على منحنى استجابة مفترض (تقدير)' }}</span>
          </div>
          <p class="subtitle">
يقارن توزيعات الميزانية باستخدام منحنى مفترض صراحةً أو منحنى مُلاءم لسجلك اليومي المرصود. سيناريوهات الفترة المُلاءمة تفترض إنفاقاً يومياً متساوياً. هذه السيناريوهات ليست توقعات سببية، ولا شيء يتغير في حملاتك.
          </p>
        </div>

        <div class="budget-controller">
          <div class="bc-field">
            <label class="budget-label" for="or_budget">مبلغ الميزانية (عملة الملف)</label>
            <input id="or_budget" type="number" [ngModel]="targetBudget()" (ngModelChange)="targetBudget.set($event)"
              (keyup.enter)="solveOptimization()" min="100" max="500000" step="500" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_horizon">فترة الميزانية</label>
            <select id="or_horizon" [ngModel]="horizon()" (ngModelChange)="horizon.set($event)" class="budget-input">
              <option [ngValue]="null">اختر…</option>
              <option value="per_30_days">لكل 30 يوماً</option>
              <option value="daily">لكل يوم (×30)</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_objective">هدف السيناريو</label>
            <select id="or_objective" class="budget-input" [ngModel]="objective()" (ngModelChange)="objective.set($event)">
              <option [ngValue]="null">اختر الهدف...</option>
              <option value="MAXIMIZE_REPORTED_VALUE">تعظيم قيمة التحويل المُبلَّغ عنها</option>
              <option value="MAXIMIZE_REVENUE">تعظيم إيراد النشاط (المصدر غير متاح)</option>
              <option value="MAXIMIZE_CONVERSIONS">تعظيم تحويلات النشاط (غير مدعوم)</option>
            </select>
            <small>القيمة المُبلَّغ عنها هي نسب إسناد وليست ربحاً ولا مبيعات مثبتة. الأهداف غير المدعومة تعيد سبباً وليس بديلاً.</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_basis">أساس النتيجة</label>
            <select id="or_basis" class="budget-input" [ngModel]="outcomeBasis()" (ngModelChange)="outcomeBasis.set($event)">
              <option [ngValue]="null">اختر أساس النتيجة...</option>
              <option value="platform_reported_credit">إسناد مُبلَّغ من المنصة وليس نتائج فريدة</option>
              <option value="common_business_events">أحداث نشاط مشتركة (المصدر غير متاح)</option>
            </select>
            <small>الاختيار يسجّل النية فقط. لا يتحقق من تكافؤ المصادر ولا يفعّل التحسين عبر المنصات.</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_custom">توزيع مخصص اختياري (JSON)</label>
            <input id="or_custom" class="budget-input" [ngModel]="customAllocationText()" (ngModelChange)="customAllocationText.set($event)" placeholder='JSON التوزيع' />
            <small>مثال: <code>{{ '{"meta":1000,"google":2000}' }}</code><br />ضمّن كل قناة مُنمذجة. يستخدم فترة الميزانية المختارة. الصفر يحاكي الإيقاف فقط إذا سمحت الحدود.</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_target">هدف قيمة مُبلَّغ عنها لـ30 يوماً (اختياري)</label>
            <input id="or_target" type="number" min="0" class="budget-input" [ngModel]="targetValue()" (ngModelChange)="targetValue.set($event)" />
            <small>سيناريو منفصل لأقل إنفاق ضمن سقف ميزانيتك، وليس وعداً بإيراد.</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_robust">حدود مقياس متينة اختيارية (JSON)</label>
            <input id="or_robust" class="budget-input" [ngModel]="robustBoundsText()" (ngModelChange)="robustBoundsText.set($event)" placeholder='JSON حدود المقياس' />
            <small>مثال: <code>{{ '{"meta":0.2,"google":0.1}' }}</code><br />خطأ كسري لكل قناة، من 0 إلى أقل من 1. صناديق المقياس المستقلة افتراضات منك وليست احتمالات.</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_curve" title="مفترض: تحدد أنت شكل الاستجابة عبر مضاعف التشبع. مُلاءم: يُقدَّر الشكل من سجل إنفاقك/إيرادك (رصدي وليس إثباتاً سببياً).">منحنى الاستجابة</label>
            <select id="or_curve" [ngModel]="curveMode()" (ngModelChange)="curveMode.set($event)" class="budget-input">
              <option value="fitted">مُلاءم من بياناتك</option>
              <option value="assumed">مفترض (تحدد أنت التشبع)</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_sat" title="افتراض صريح: سقف الإيراد كمضاعف للإيراد المرصود. بلا قيمة افتراضية. يُستخدم مع المنحنى المفترض فقط.">مضاعف التشبع (افتراض)</label>
            <input id="or_sat" type="number" [ngModel]="saturation()" (ngModelChange)="saturation.set($event)"
              (keyup.enter)="solveOptimization()" min="1.1" max="20" step="0.1" [placeholder]="curveMode() === 'fitted' ? 'لا يُستخدم مع المُلاءم' : 'مثال: 3'" [disabled]="curveMode() === 'fitted'" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_mode" title="exact ينفق الميزانية كلها؛ at_most قد ينفق أقل إذا كان العائد الحدي دون حدك الأدنى.">وضع الميزانية</label>
            <select id="or_mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)" class="budget-input">
              <option [ngValue]="null">غير محدد</option>
              <option value="exact">exact (إنفاق الكل)</option>
              <option value="at_most">at most (قد ينفق أقل)</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_minroas" title="أوقف الإنفاق حيث يقل ROAS الحدي عن هذه القيمة.">أدنى ROAS حدي (مع at most فقط)</label>
            <input id="or_minroas" type="number" [ngModel]="minRoas()" (ngModelChange)="minRoas.set($event)" [disabled]="mode() !== 'at_most'" min="0.01" step="0.1" placeholder="مع at most فقط" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_lh">فترة حدود القنوات</label>
            <select id="or_lh" [ngModel]="limitsHorizon()" (ngModelChange)="limitsHorizon.set($event)" class="budget-input">
              <option [ngValue]="null">بلا حدود</option>
              <option value="per_30_days">لكل 30 يوماً</option>
              <option value="daily">لكل يوم</option>
            </select>
          </div>
          @if (limitsHorizon()) {
            @for (ch of channels; track ch) {
              <div class="bc-field" [attr.data-limits]="ch">
                <span class="budget-label">{{ ch }} أدنى / أقصى</span>
                <div style="display:flex;gap:6px">
                  <input [id]="'or_min_' + ch" type="number" min="0" placeholder="أدنى" [ngModel]="limits()[ch].min" (ngModelChange)="setLimit(ch,'min',$event)" class="budget-input" />
                  <input [id]="'or_max_' + ch" type="number" min="0" placeholder="أقصى" [ngModel]="limits()[ch].max" (ngModelChange)="setLimit(ch,'max',$event)" class="budget-input" />
                </div>
              </div>
            }
          }
          @if (validationErrors().length) {
            <div class="or-validation" role="alert" style="flex-basis:100%;color:#f87171;font-size:13px">
              @for (e of validationErrors(); track e) { <div>{{ e }}</div> }
            </div>
          }
          <app-button variant="primary" [loading]="isLoading()" [disabled]="validationErrors().length > 0" (clicked)="solveOptimization()">حل النموذج</app-button>
          
        </div>
      </div>

      @if (rawData() && !data()) {
        <div class="or-stale" role="status" style="padding:12px;margin:12px 0;border:1px solid #f59e0b;border-radius:8px;background:rgba(245,158,11,.1)">
          <strong>تغيّرت المدخلات.</strong> النتيجة السابقة مخفية لأنها حُسبت لمدخلات مختلفة. اضغط حل النموذج.
        </div>
      }
      @if (data() && data()?.status !== 'ok') {
        <div class="or-status" role="status" style="padding:16px;margin:16px 0;border:1px solid #f59e0b;border-radius:8px;background:rgba(245,158,11,.1)">
          <strong>{{ data()?.status === 'infeasible' ? 'لا يوجد توزيع يناسب الحدود المذكورة' : (data()?.status === 'constraints_required' ? 'الميزانية والافتراض مطلوبان' : (data()?.status === 'no_allocation' ? 'لا توزيع: لا شيء يتجاوز أدنى ROAS حدي لديك' : (data()?.status === 'insufficient_data_quality' ? 'جودة البيانات أقل من أن تسمح بالتحسين' : 'لم يُنتج سيناريو'))) }}</strong>
          <p style="margin:6px 0 0">{{ data()?.status_message }}</p>
        </div>
      }
      @if (data()?.warnings?.length) {
        <div class="or-warnings" role="note" aria-label="التحذيرات والقنوات المستبعدة" style="padding:12px;margin:12px 0;border-radius:8px;background:rgba(99,102,241,.08);font-size:13px">
          <strong>{{ data()?.status === 'ok' ? 'اقرأ قبل استخدام هذا السيناريو' : 'لماذا لم تُنتج أرقام' }}</strong>
          @for (w of data()?.warnings; track w) { <div>{{ w }}</div> }
        </div>
      }

      @if (data()?.recommendation_certificate; as rc) {
        <div class="or-cert" role="note" aria-label="شهادة التوصية"
             [ngStyle]="{ 'padding': '12px', 'margin': '12px 0', 'border-radius': '8px', 'font-size': '13px', 'border': '1px solid',
              'border-color': rc.verdict === 'certified' ? '#10b981' : (rc.verdict === 'certified_with_caveats' ? '#f59e0b' : '#f87171'),
              'background': rc.verdict === 'certified' ? 'rgba(16,185,129,.08)' : (rc.verdict === 'certified_with_caveats' ? 'rgba(245,158,11,.08)' : 'rgba(248,113,113,.08)') }">
          <strong>شهادة التوصية: {{ rc.verdict === 'certified' ? 'معتمدة' : (rc.verdict === 'certified_with_caveats' ? 'معتمدة مع تحفظات' : 'غير معتمدة') }}</strong>
          @for (chk of rc.checks; track chk.id) {
            <div>{{ chk.status === 'pass' ? '✓' : (chk.status === 'warn' ? '!' : (chk.status === 'skipped' ? '–' : '✗')) }} {{ chk.id }}: {{ chk.detail }}</div>
          }
          @if (rc.caveats?.length) {
            <div style="margin-top:6px"><strong>التحفظات</strong>
              @for (cv of rc.caveats; track cv) { <div>{{ cv }}</div> }
            </div>
          }
          <small>{{ rc.note }} المحرك {{ rc.engine }} v{{ rc.engine_version }}@if (rc.run_id) {, التشغيل #{{ rc.run_id }}}.</small>
        </div>
      }
      <section class="or-backtest" style="margin:12px 0;padding:12px;border:1px solid rgba(148,163,184,.35);border-radius:8px;font-size:13px">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <strong>اختبار رجعي (إعادة تشغيل النموذج على آخر 7 أيام غير مرئية)</strong>
          <button type="button" (click)="runBacktest()" [disabled]="backtestLoading()">{{ backtestLoading() ? 'قيد التشغيل…' : 'تشغيل الاختبار الرجعي' }}</button>
        </div>
        @if (backtest(); as bt) {
          @if (bt.status === 'ok') {
            <div style="margin-top:8px">
              المحفظة: الإيراد المُنمذج عند إنفاقك الفعلي {{ bt.portfolio.modeled_revenue_at_actual_spend | number:'1.0-2' }} مقابل الفعلي المُبلَّغ {{ bt.portfolio.actual_revenue | number:'1.0-2' }}
              (الخطأ {{ bt.portfolio.prediction_error_rel === null ? 'غير متاح' : (bt.portfolio.prediction_error_rel * 100 | number:'1.0-1') + '%' }}).
              عند توزيع المحسّن لنفس الميزانية: {{ bt.portfolio.modeled_revenue_at_optimal_spend | number:'1.0-2' }}
              (الزيادة المقدّرة {{ bt.portfolio.opportunity_gain_rel === null ? 'غير متاح' : (bt.portfolio.opportunity_gain_rel * 100 | number:'1.0-1') + '%' }}).
            </div>
            @for (ch of bt.channels; track ch.channel) {
              <div style="margin-top:4px">{{ ch.channel }} ({{ ch.model }}): الإنفاق {{ ch.eval_spend | number:'1.0-2' }}, الفعلي {{ ch.actual_revenue | number:'1.0-2' }}, المتوقع {{ ch.modeled_revenue_at_actual_spend | number:'1.0-2' }}, الخطأ {{ ch.prediction_error_rel === null ? 'غير متاح' : (ch.prediction_error_rel * 100 | number:'1.0-1') + '%' }}, الإنفاق الأمثل {{ ch.optimal_spend | number:'1.0-2' }}</div>
            }
            @for (ex of bt.excluded; track ex) { <div>مستبعد: {{ ex }}</div> }
            @for (cv of bt.caveats; track cv) { <small style="display:block;margin-top:4px">{{ cv }}</small> }
          } @else {
            <p style="margin-top:8px">امتنع الاختبار الرجعي: {{ bt.reason || bt.status }}</p>
            @for (ex of bt.excluded; track ex) { <div>{{ ex }}</div> }
          }
        }
      </section>
      @if (pacing(); as pc) {
        <section style="margin:12px 0;padding:12px;border:1px solid rgba(148,163,184,.35);border-radius:8px;font-size:13px">
          <strong>خطة الوتيرة اليومية (الـ14 يوماً القادمة، وتيرة متساوية مثبتة الأمثلية CP-SAT)</strong>
          @if (pc.status === 'ok') {
            @for (row of pc.plan | keyvalue; track row.key) {
              <div style="margin-top:6px"><b>{{ row.key }}</b> (المجموع {{ pc.totals[row.key] | number:'1.0-2' }}):
                {{ row.value[0] | number:'1.0-2' }}, {{ row.value[1] | number:'1.0-2' }}, {{ row.value[2] | number:'1.0-2' }}, {{ row.value[3] | number:'1.0-2' }}, {{ row.value[4] | number:'1.0-2' }}, {{ row.value[5] | number:'1.0-2' }}, {{ row.value[6] | number:'1.0-2' }} … (الأيام 1-7 من {{ pc.days }})
              </div>
            }
            <small style="display:block;margin-top:4px">الحلّال: {{ pc.certificate.solver }} {{ pc.certificate.ortools_version }}, {{ pc.certificate.optimality }}, إجمالي الانحراف {{ pc.certificate.objective_deviation | number:'1.0-2' }}. {{ pc.note }}</small>
          } @else {
            <p style="margin-top:8px">الوتيرة غير متاحة: {{ pc.reason || pc.status }}</p>
          }
        </section>
      }
      <button type="button" style="margin:8px 0" (click)="runPacing()" [disabled]="pacingLoading()">{{ pacingLoading() ? 'جارٍ التخطيط…' : 'تخطيط وتيرة 14 يوماً' }}</button>
      @if (data()?.status === 'ok' && data()?.solver_certificate; as c) {
        <div class="or-warnings" role="note" style="padding:12px;margin:12px 0;border-radius:8px;background:rgba(16,185,129,.08);font-size:13px">
          <strong>نجح فحص الحلّال</strong>
          <div>فجوة الميزانية {{ c.budget_residual | number:'1.0-8' }} (المسموح {{ c.budget_tolerance | number:'1.0-8' }}); فجوة الأمثلية {{ c.stationarity_residual | number:'1.0-10' }} (المسموح {{ c.stationarity_tolerance | number:'1.0-8' }}); الحدود مُحترَمة: {{ c.within_bounds ? 'نعم' : 'لا' }}.</div>
          <div>{{ c.scope }}</div>
        </div>
      }

      @if (data()?.objective_preflight; as pf) {
        <section class="or-preflight" style="margin:16px 0;padding:16px;border:1px solid #64748b;border-radius:8px;overflow-wrap:anywhere">
          <h3>الهدف وأساس النتيجة</h3>
          <p>{{ pf.selection.objective || 'لم يُختر هدف' }} / {{ pf.selection.outcome_basis || 'لم يُختر أساس نتيجة' }}</p>
          <p>{{ pf.reason }}</p>
          @if (pf.missing_inputs.length) { <p>ناقص: {{ pf.missing_inputs.join(', ') }}</p> }
          @for (source of pf.source_limitations; track source.source_key) { <p>المصدر {{ source.source_key.slice(0, 8) }} غير موثّق: {{ source.unverified_dimensions.join(', ') }}</p> }
          <small>{{ pf.limits }}</small>
        </section>
      }
      @if (data()?.descriptive_reported_sources; as sources) {
        @if ((sources.groups | keyvalue).length) {
          <section class="or-reported-sources" style="margin:16px 0;padding:16px;border:1px solid #64748b;border-radius:8px;overflow-wrap:anywhere">
            <h3>حسابات مُبلَّغ عنها من المصدر، وليست توزيعاً</h3>
            @for (item of sources.groups | keyvalue; track item.key) {
              <p>{{ item.value.provider }} / الحساب {{ item.value.connected_ad_account_id }} / {{ item.value.currency }}:
              @if (item.value.status === 'reported') {
                {{ item.value.platform_reported_conversions | number:'1.0-4' }} تحويلات مُبلَّغ عنها من المنصة؛
                {{ item.value.platform_reported_conversion_value | number:'1.0-4' }} قيمة تحويل مُبلَّغ عنها.
              } @else { محجوب. {{ item.value.reason }} }</p>
            }
            <small>{{ sources.note }}</small>
          </section>
        }
      }
      @if (data()?.data_quality; as dq) {
        <div class="dq-panel" role="note" aria-label="جودة البيانات" style="padding:12px;margin:12px 0;border-radius:8px;background:rgba(148,163,184,.08);font-size:13px">
          <strong>جودة البيانات (نافذة {{ dq.window.days }} يوماً تنتهي في {{ dq.window.end }})</strong>
          @if (!dq.portfolio.optimize_allowed) {
            <div class="dq-gate" role="alert" style="margin-top:6px;color:#f87171">
              التحسين متوقف: {{ dq.portfolio.gate_reason }}
            </div>
          }
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px">
            @for (entry of dq.channels | keyvalue; track entry.key) {
              <div class="dq-channel" [attr.data-channel]="entry.key" style="border:1px solid rgba(148,163,184,.25);border-radius:8px;padding:8px 10px;min-width:180px">
                <div><strong>{{ entry.key }}</strong>، الدرجة {{ entry.value.score }}/100 ({{ entry.value.level }})</div>
                @for (chk of entry.value.checks; track chk.id) {
                  @if (chk.status !== 'pass') {
                    <div style="color:#fbbf24;margin-top:4px">{{ chk.detail }}</div>
                  }
                }
              </div>
            }
            <div class="dq-channel" data-channel="portfolio" style="border:1px solid rgba(148,163,184,.25);border-radius:8px;padding:8px 10px;min-width:180px">
              <div><strong>المحفظة</strong>، {{ dq.portfolio.score === null ? 'بلا درجة' : dq.portfolio.score + '/100' }}؛ حد التحسين {{ dq.portfolio.threshold }}/100</div>
            </div>
          </div>
        </div>
      }

      @if (data()) { <app-suggestions [items]="sugItems()" [snapshotId]="snapshotId()" [query]="suggestQuery()"></app-suggestions> }

      <!-- Key KPI Cards -->
      @if (data()?.status === 'ok') {
        <div class="typing-legend" role="note" style="font-size:12px;color:#94a3b8;margin:8px 0">
          <span class="type-badge observed" style="border:1px solid #10b981;border-radius:4px;padding:1px 6px;margin-right:6px">مرصود</span> مقيس من بيانات منصاتك (ACTUAL).
          <span class="type-badge scenario" style="border:1px solid var(--brand-gold);border-radius:4px;padding:1px 6px;margin:0 6px 0 12px">سيناريو</span> محسوب تحت المنحنى المذكور؛ تقدير وليس توقعاً. مخرجات التوقع في أماكن أخرى تستخدم EXPECTED.
        </div>
        <div class="kpi-grid">
          <!-- Total Optimal Revenue -->
          <div class="kpi-card highlight">
            <div class="kpi-header">
              <span class="kpi-label">إيراد السيناريو (منحنى {{ curveMode() }})</span>
              <span class="kpi-pill success">{{ data()!.revenue_gain_delta >= 0 ? '+' : '' }}{{ data()!.revenue_gain_percentage }}% مقابل المزيج بنفس الإنفاق</span>
            </div>
            <div class="kpi-value">{{ data()!.optimal_total_revenue | number:'1.0-0' }}</div>
            <div class="kpi-subtext">
              أثر إعادة التوزيع: {{ data()!.revenue_gain_delta >= 0 ? '+' : '' }}{{ data()!.revenue_gain_delta | number:'1.0-0' }} مقارنةً بمزيجك الحالي بنفس إجمالي الإنفاق ({{ data()?.comparison?.reference_spend | number:'1.0-0' }}).
              مقابل الـ30 يوماً المرصودة: الإنفاق {{ (data()?.comparison?.spend_change_vs_observed ?? 0) >= 0 ? '+' : '' }}{{ data()?.comparison?.spend_change_vs_observed | number:'1.0-0' }}, الإيراد {{ (data()?.comparison?.revenue_change_vs_observed ?? 0) >= 0 ? '+' : '' }}{{ data()?.comparison?.revenue_change_vs_observed | number:'1.0-0' }}. ليس ربحاً.
            </div>
          </div>

          <!-- Optimal Blended ROAS -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">ROAS المدمج المحسّن</span>
              <span class="kpi-pill info">{{ data()!.roas_gain_delta >= 0 ? '+' : '' }}{{ data()!.roas_gain_delta | number:'1.2-2' }}x مقابل المزيج بنفس الإنفاق</span>
            </div>
            <div class="kpi-value">{{ data()!.optimal_blended_roas | number:'1.2-2' }}x</div>
            <div class="kpi-subtext">
              ROAS المزيج بنفس الإنفاق: {{ data()?.comparison?.baseline_roas_same_spend | number:'1.2-2' }}x. ROAS المرصود: {{ data()!.current_blended_roas | number:'1.2-2' }}x
            </div>
          </div>

          <!-- Equilibrium Marginal Return -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">عتبة التوازن (&lambda;*)</span>
              <span class="kpi-pill">أمثل الحلّال (منحنى {{ curveMode() }})</span>
            </div>
            <div class="kpi-value">{{ data()!.equilibrium_lambda | number:'1.3-3' }}x</div>
            <div class="kpi-subtext">
              العائد الحدي متساوٍ للقنوات الداخلية؛ والقنوات المقيّدة قد تختلف.
            </div>
          </div>

          <!-- Optimization Solver Status -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">نتيجة الحلّال</span>
              <span class="kpi-pill success">ضمن التسامح</span>
            </div>
            <div class="kpi-value text-base">أمثل على المنحنى المختار</div>
            <div class="kpi-subtext">
              أمثل لمنحنى الاستجابة المختار فقط. وليس توقعاً للنتائج الفعلية.
            </div>
          </div>
        </div>

        <!-- Interactive Visual Graphs Stage -->
        <div class="graphs-grid">
          <!-- Graph 1: Convex Efficiency Frontier -->
          @if (data()!.frontier_curve.length) {
          <div class="graph-card">
            <div class="card-header">
              <div>
                <h3 class="card-title">حدّ الكفاءة عبر القنوات</h3>
                <p class="card-desc">منحنى عوائد متناقصة مقعّر يوضح الإيراد مقابل إجمالي رأس المال الموزّع.</p>
              </div>
              <div class="legend-row">
                <span class="legend-item"><span class="dot curve-dot"></span> المنحنى الأمثل</span>
                <span class="legend-item"><span class="dot current-dot"></span> سيناريو الميزانية المختارة</span>
              </div>
            </div>

            <div class="chart-container">
              <svg viewBox="0 0 600 240" class="frontier-svg">
                <defs>
                  <linearGradient id="frontier-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="var(--brand-gold)" stop-opacity="0.35"/>
                    <stop offset="100%" stop-color="var(--brand-gold)" stop-opacity="0.0"/>
                  </linearGradient>
                </defs>

                <!-- Grid Lines -->
                <line x1="50" y1="20" x2="570" y2="20" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3"/>
                <line x1="50" y1="80" x2="570" y2="80" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3"/>
                <line x1="50" y1="140" x2="570" y2="140" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 3"/>
                <line x1="50" y1="200" x2="570" y2="200" stroke="rgba(255,255,255,0.12)"/>

                <!-- Y-Axis Labels -->
                <text x="40" y="24" fill="#94a3b8" font-size="10" text-anchor="end">{{ getMaxFrontierRevenue() | number:'1.0-0' }}</text>
                <text x="40" y="114" fill="#94a3b8" font-size="10" text-anchor="end">{{ (getMaxFrontierRevenue() / 2) | number:'1.0-0' }}</text>
                <text x="40" y="204" fill="#94a3b8" font-size="10" text-anchor="end">0</text>

                <text x="50" y="225" fill="#64748b" font-size="10">0 budget</text><text x="570" y="225" text-anchor="end" fill="#64748b" font-size="10">{{ getMaxFrontierBudget() | number:'1.0-0' }} budget</text>
                <!-- Frontier Area & Line -->
                <path [attr.d]="getFrontierAreaPath()" fill="url(#frontier-fill)"/>
                <path [attr.d]="getFrontierLinePath()" fill="none" stroke="var(--brand-gold)" stroke-width="3" stroke-linecap="round"/>

                <!-- Curve Nodes -->
                @for (pt of data()!.frontier_curve; track pt.budget) {
                  <circle 
                    [attr.cx]="getPointX(pt.budget)" 
                    [attr.cy]="getPointY(pt.expected_revenue)" 
                    [attr.r]="pt.is_current ? 6 : 3.5" 
                    [attr.fill]="pt.is_current ? '#10b981' : 'var(--brand-coral)'"
                    stroke="#ffffff"
                    [attr.stroke-width]="pt.is_current ? 2.5 : 1"
                  />
                }
              </svg>
            </div>
          </div>

          }
          <!-- Graph 2: Current vs Optimal Spend Reallocation -->
          <div class="graph-card">
            <div class="card-header">
              <div>
                <h3 class="card-title">إعادة التوزيع الأمثل للميزانية</h3>
                <p class="card-desc">الإنفاق الحالي مقابل توزيع السيناريو (منحنى {{ curveMode() }}) لكل منصة.</p>
              </div>
              <div class="legend-row">
                <span class="legend-item"><span class="dot current-bar-dot"></span> الفعلي (ACTUAL)</span>
                <span class="legend-item"><span class="dot optimal-bar-dot"></span> سيناريو (SCENARIO)</span>
              </div>
            </div>

            <div class="bars-container">
              @for (c of data()!.channel_allocations; track c.channel) {
                <div class="channel-realloc-row">
                  <div class="channel-meta">
                    <div class="channel-name-group">
                      <app-icon [name]="c.channel" [size]="18"></app-icon>
                      <span class="channel-title">{{ c.display_name }}</span>
                    </div>
                    <span [class]="'action-pill ' + c.action.toLowerCase()">
                      {{ c.action === 'SCALE_UP' ? 'إزاحة +' + c.delta_vs_baseline_percentage + '% مقابل المزيج بنفس الإنفاق' : (c.action === 'SCALE_DOWN' ? 'إزاحة ' + c.delta_vs_baseline_percentage + '% مقابل المزيج بنفس الإنفاق' : 'قريب من المزيج الحالي') }}
                    </span>
                  </div>

                  <div class="comparative-bars">
                    <!-- Current Bar -->
                    <div class="bar-row">
                      <div class="bar-track">
                        <div class="bar-fill current" [style.width.%]="getBarPercent(c.current_spend)"></div>
                      </div>
                      <span class="bar-value">{{ c.current_spend | number:'1.0-0' }}</span>
                    </div>

                    <!-- Optimal Bar -->
                    <div class="bar-row">
                      <div class="bar-track">
                        <div class="bar-fill optimal" [style.width.%]="getBarPercent(c.optimal_spend)"></div>
                      </div>
                      <span class="bar-value highlight">{{ c.optimal_spend | number:'1.0-0' }}</span>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>

        @if (data()!.recommendations.length) {
        <!-- Actionable Algorithmic Directives -->
        <div class="directives-section">
          <div class="section-header">
            <div>
              <h3 class="section-title">توجيهات القرار الخوارزمية</h3>
              <p class="section-subtitle">خطوات سيناريو محسوبة على المنحنى المختار. ليست نصيحة تشغيلية.</p>
            </div>
          </div>

          <div class="directives-grid">
            @for (rec of data()!.recommendations; track rec.title) {
              <div [class]="'directive-card ' + rec.severity.toLowerCase()">
                <div class="directive-top">
                  <span class="directive-type">{{ rec.type | titlecase }}</span>
                  @if (rec.projected_revenue_lift !== 0) {
                    <span class="lift-pill">{{ rec.projected_revenue_lift > 0 ? '+' : '' }}{{ rec.projected_revenue_lift | number:'1.0-0' }} مقابل المزيج بنفس الإنفاق</span>
                  }
                </div>
                <h4 class="directive-title">{{ rec.title }}</h4>
                <p class="directive-desc">{{ rec.description }}</p>
              </div>
            }
          </div>
        </div>

        }
        <!-- Channel Detailed Breakdown Table -->
        <div class="table-card">
          <div class="table-header">
            <h4>تفصيل حساسية القنوات والتحسين</h4>
          </div>
          <table class="or-table">
            <thead>
              <tr>
                <th>المنصة الإعلانية</th>
                <th>الإنفاق الحالي</th>
                <th>الإنفاق الأمثل</th>
                <th>الفرق (عملة الحساب)</th>
                <th>نموذج الاستجابة</th>
                <th>ROAS الحدي الحالي</th>
                <th>ROAS الحدي الأمثل</th>
                <th>ROAS المتوقع</th>
                <th style="min-width:160px">الحصة مقابل مزيج نفس الميزانية (ليست الإنفاق الفعلي)</th>
              </tr>
            </thead>
            <tbody>
              @for (row of data()!.channel_allocations; track row.channel) {
                <tr>
                  <td>
                    <div class="platform-cell">
                      <app-icon [name]="row.channel" [size]="16"></app-icon>
                      <span class="font-semibold">{{ row.display_name }}</span>
                    </div>
                  </td>
                  <td>{{ row.current_spend | number:'1.0-0' }}</td>
                  <td class="font-semibold highlight">{{ row.optimal_spend | number:'1.0-0' }}</td>
                  <td [class]="row.delta_spend >= 0 ? 'text-success' : 'text-danger'">
                    {{ row.delta_spend >= 0 ? '+' : '' }}{{ row.delta_spend | number:'1.0-0' }} ({{ row.delta_spend_percentage }}%)
                  </td>
                  <td>
                    {{ row.model ? row.model : 'مفترض' }}
                    @if (row.extrapolates_beyond_support) {
                      <span class="lift-pill" style="margin-left:4px" title="السيناريو ينفق خارج نطاق الإنفاق المرصود لهذه القناة؛ تعامل معه بحذر إضافي.">استقراء</span>
                    }
                  </td>
                  <td>{{ row.marginal_roas_current }}x</td>
                  <td class="font-semibold">{{ row.marginal_roas_optimal }}x</td>
                  <td class="font-semibold">{{ row.optimal_roas }}x</td>
                  <td>
                    <span [class]="'action-pill ' + row.action.toLowerCase()" style="display:inline-block;line-height:1.5;white-space:normal">
                      {{ row.action === 'SCALE_UP' ? 'حصة أعلى مقابل مزيج نفس الميزانية' : row.action === 'SCALE_DOWN' ? 'حصة أقل مقابل مزيج نفس الميزانية' : 'قريب من مزيج نفس الميزانية' }}
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (data()?.target_scenario; as target) {
          <section class="table-card target-card" style="padding:20px">
            <h3>سيناريو هدف أقل إنفاق</h3>
            @if (target.status === 'ok') {
              <p>القيمة المُبلَّغ عنها المستهدفة لـ30 يوماً {{ target.target_reported_value | number:'1.2-2' }}. القيمة المُنمذجة {{ target.modeled_conversion_value | number:'1.2-2' }} عند إنفاق {{ target.total_spend | number:'1.2-2' }}.</p>
              <p>فجوة بحث الإنفاق المعتمدة: {{ target.budget_gap | number:'1.2-6' }}.</p>
              @for (row of target.channels; track row.channel) {<p>{{ row.channel }}: spend {{ row.spend | number:'1.2-2' }}, modeled value {{ row.modeled_conversion_value | number:'1.2-2' }}.</p>}
              <p>{{ target.note }}</p>
            } @else {<p>{{ target.status }}: {{ target.reason }}</p>}
          </section>
        }
        @if (data()?.robust_scenario; as robust) {
          <div class="table-card robust-card" style="padding:20px;margin:20px 0">
            <h3>سيناريو ميزانية متين بالصناديق</h3>
            @if (robust.status === 'ok') {
              <p>القيمة المُبلَّغ عنها الاسمية: {{ robust.nominal_conversion_value | number:'1.2-2' }}. أسوأ حالة مشتركة: {{ robust.worst_case_conversion_value | number:'1.2-2' }}.</p>
              <div style="overflow-x:auto"><table class="or-table"><thead><tr><th>القناة</th><th>إنفاق السيناريو</th><th>قيمة أسوأ حالة</th><th>حد المقياس</th></tr></thead><tbody>
                @for (row of robust.channels; track row.channel) {<tr><td>{{ row.channel }}</td><td>{{ row.spend | number:'1.2-2' }}</td><td>{{ row.worst_case_conversion_value | number:'1.2-2' }}</td><td>{{ row.scale_error_bound | percent }}</td></tr>}
              </tbody></table></div><p style="margin-top:12px">{{ robust.note }}</p>
            } @else { <p>{{ robust.status }}: {{ robust.reason }}</p> }
          </div>
        }

        @if (data()?.response_curve_charts?.length) {
          <section class="response-chart-section">
            <h3>منحنيات الاستجابة المُلاءمة والعائد الحدي</h3>
            <p>سيناريو (SCENARIO) بإنفاق يومي متساوٍ على 30 يوماً. العلامات المتقطعة تُظهر حدود الدعم المرصود عندما تقع داخل النطاق المرسوم. قارن قيم الدعم المذكورة؛ ما خارجها استقراء وليس أثراً مثبتاً.</p>
            <div class="graphs-grid">
              @for (chart of data()!.response_curve_charts; track chart.channel) {
                <div class="graph-card">
                  <h4>{{ chart.channel }} · {{ chart.model }}</h4>
                  <p>دعم الإنفاق {{ chart.support_min | number:'1.0-0' }} إلى {{ chart.support_max | number:'1.0-0' }}.</p>
                  <svg viewBox="0 0 600 220" style="width:100%;height:220px" role="img" [attr.aria-label]="chart.channel + ' القيمة المُبلَّغ عنها المُنمذجة حسب الإنفاق'">
                    <text x="20" y="15" fill="#64748b" font-size="11">القيمة المُبلَّغ عنها المُنمذجة، الحد الأقصى {{ responseMax(chart,'modeled_value') | number:'1.0-0' }}</text>
                    <line x1="50" y1="185" x2="570" y2="185" stroke="#94a3b8" />
                    <path [attr.d]="responsePath(chart,'modeled_value')" fill="none" stroke="var(--brand-gold)" stroke-width="3" />
                    @if (chart.support_min <= chart.points[20].spend) {<line [attr.x1]="responseSupportX(chart,chart.support_min)" y1="25" [attr.x2]="responseSupportX(chart,chart.support_min)" y2="185" stroke="#f59e0b" stroke-dasharray="4 4" />}
                    @if (chart.support_max <= chart.points[20].spend) {<line [attr.x1]="responseSupportX(chart,chart.support_max)" y1="25" [attr.x2]="responseSupportX(chart,chart.support_max)" y2="185" stroke="#f59e0b" stroke-dasharray="4 4" />}
                    <text x="50" y="205" fill="#64748b" font-size="11">0 إنفاق</text><text x="570" y="205" text-anchor="end" fill="#64748b" font-size="11">{{ chart.points[20].spend | number:'1.0-0' }} إنفاق</text>
                  </svg>
                  <svg viewBox="0 0 600 220" style="width:100%;height:220px" role="img" [attr.aria-label]="chart.channel + ' العائد الحدي حسب الإنفاق'">
                    <text x="20" y="15" fill="#64748b" font-size="11">القيمة الحدية / وحدة ميزانية، الحد الأقصى {{ responseMax(chart,'marginal_return') | number:'1.2-2' }}</text>
                    <line x1="50" y1="185" x2="570" y2="185" stroke="#94a3b8" />
                    <path [attr.d]="responsePath(chart,'marginal_return')" fill="none" stroke="#059669" stroke-width="3" />
                    <text x="50" y="205" fill="#64748b" font-size="11">0 إنفاق</text><text x="570" y="205" text-anchor="end" fill="#64748b" font-size="11">{{ chart.points[20].spend | number:'1.0-0' }} إنفاق</text>
                  </svg>
                </div>
              }
            </div>
          </section>
        }

        @if(data()?.sensitivity?.status==='partial') {<div class="source-note">الحساسية غير مكتملة. حُجب الاستقرار لأن بعض الاضطرابات كانت غير ممكنة أو غير معتمدة. التشغيلات المكتملة لا تثبت الاستقرار الكلي.</div>}
        <!-- Deterministic sensitivity (not a probability) -->
        @if (data()?.sensitivity?.status === 'ok'; as hasSens) {
          <div class="sens-panel" role="note" style="padding:12px;margin:12px 0;border-radius:8px;background:rgba(148,163,184,.08);font-size:13px">
            <strong>الاستقرار: {{ data()!.sensitivity!.stability }}</strong>
            <div>أكبر إزاحة في الحصة تحت اضطراب المنحنى بمقدار +/-{{ data()!.sensitivity!.perturbation_percent }}%: {{ data()!.sensitivity!.max_share_shift_pp }} نقطة مئوية (مستقر أقل من {{ data()!.sensitivity!.thresholds_pp?.stable_below }}، متوسط أقل من {{ data()!.sensitivity!.thresholds_pp?.moderate_below }}).</div>
            <div style="color:#94a3b8;margin-top:4px">{{ data()!.sensitivity!.label }}</div>
          </div>
        }

        <!-- Stress ranges (not prediction intervals) -->
        @if (data()?.stress?.status === 'ok' && data()!.stress!.channels.length) {
          <div class="table-card stress-card">
            <div class="table-header">
              <h4>نطاق الضغط لكل قناة</h4>
              <p style="font-size:12px;color:#94a3b8;margin:4px 0 0">{{ data()!.stress!.label }}</p>
            </div>
            <table class="or-table">
              <thead>
                <tr><th>القناة</th><th>إنفاق السيناريو</th><th>المتوقع</th><th>الأفضل</th><th>الأسوأ</th><th>مصدر عدم اليقين</th></tr>
              </thead>
              <tbody>
                @for (sc of data()!.stress!.channels; track sc.channel) {
                  <tr>
                    <td class="font-semibold">{{ sc.channel }}</td>
                    <td>{{ sc.spend | number:'1.0-0' }}</td>
                    <td class="highlight">{{ sc.expected | number:'1.0-0' }}</td>
                    <td class="text-success">{{ sc.best | number:'1.0-0' }}</td>
                    <td class="text-danger">{{ sc.worst | number:'1.0-0' }}</td>
                    <td style="font-size:12px">{{ sc.u_source }} (u = {{ sc.u }})</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        <!-- Structured recommendations (spec-shaped) -->
          @if (data()?.custom_scenario; as cs) {
            <section class="directives-section">
              <h3>سيناريو التوزيع المخصص</h3>
              @if (cs.status === 'ok') {
                <p>سيناريو (SCENARIO) إنفاق {{ cs.spend | number:'1.0-2' }}, قيمة التحويل المُنمذجة {{ cs.modeled_conversion_value | number:'1.0-2' }}, ROAS المُنمذج {{ cs.modeled_roas | number:'1.2-2' }}.</p>
                <p>{{ cs.note }}</p>
                @for (c of cs.channels; track c.channel) { <p>{{ c.channel }}: spend {{ c.spend | number:'1.0-2' }}, modeled value {{ c.modeled_conversion_value | number:'1.0-2' }} {{ c.extrapolates_beyond_support ? '(outside observed support)' : '' }}</p> }
              } @else { <p>{{ cs.status }}: {{ cs.reason }}</p> }
            </section>
          }
        @if (data()?.structured_recommendations?.length) {
          <div class="directives-section struct-recs">
            <div class="section-header">
              <div>
                <h3 class="section-title">التوصيات المنظّمة</h3>
                <p class="section-subtitle">قائمة على سيناريو، محاكاة فقط. الثقة فارغة (null) حيث لا توجد ثقة معايَرة، مع ذكر السبب.</p>
              </div>
            </div>
            <div class="directives-grid">
              @for (rec of data()!.structured_recommendations; track rec.id) {
                <div [class]="'directive-card ' + rec.severity.toLowerCase()" [attr.data-rec-id]="rec.id">
                  <div class="directive-top">
                    <span class="directive-type">{{ rec.type | titlecase }}</span>
                    <span class="lift-pill">{{ rec.action.type === 'SIMULATION_ONLY' ? 'محاكاة فقط' : rec.action.type }}</span>
                  </div>
                  <h4 class="directive-title">{{ rec.title }}</h4>
                  <p class="directive-desc">{{ rec.description }}</p>
                  <p class="directive-desc" style="font-size:12px;color:#94a3b8">
                    الإنفاق الفعلي (ACTUAL) {{ rec.observed.value | number:'1.0-2' }}. خط أساس مزيج نفس الميزانية {{ rec.baseline.value | number:'1.0-2' }}. إنفاق السيناريو {{ rec.scenario?.value | number:'1.0-2' }}; التغيّر مقابل خط أساس نفس الميزانية {{ rec.change_percent }}%. التغيّر مقابل الإنفاق الفعلي {{ rec.change_vs_actual_percent }}%. النموذج {{ rec.model.name }} v{{ rec.model.version }}. الاستقرار: {{ rec.stability }}.
                    @if (rec.confidence === null) {
                      <span class="conf-reason">الثقة: غير متاحة: {{ rec.confidence_reason }}</span>
                    } @else {
                      <span>الثقة: {{ rec.confidence }}</span>
                    }
                  </p>
                </div>
              }
            </div>
          </div>
        }

        <!-- Reproducibility footer -->
        @if (data()?.reproducibility; as rep) {
          <div class="repro-footer" role="contentinfo" style="font-size:12px;color:#64748b;margin:16px 0 4px">
            التشغيل #{{ rep.run_id }} · {{ rep.engine }} v{{ rep.engine_version }} · بصمة المدخلات {{ rep.input_hash | slice:0:12 }}… · {{ rep.created_at | date:'yyyy-MM-dd HH:mm':'UTC' }} UTC. الأرشيف: {{ rep.archive_status || 'غير متاح' }}. إعادة التشغيل تتطلب نفس إصدار المحرك.
            <app-button variant="outline" size="sm" (clicked)="replayRun(rep.run_id)">إعادة تشغيل الأساس المُلاءم المؤرشف</app-button>
            @if (replayMessage()) {<p>{{ replayMessage() }}</p>}
          </div>
        }
      } @else if (isLoading()) {
        <div class="loading-state">
          <div class="spinner"></div>
          <p>جارٍ حل نموذج التحسين المحدّب غير الخطي...</p>
        </div>
      }
    </div>
  `,
  styles: [`
    .or-page {
      display: flex;
      flex-direction: column;
      gap: 1.75rem;
    }

    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 1.25rem;
    }

    .header-badge-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .title {
      font-size: 1.625rem;
      font-weight: 700;
      color: var(--text-main);
      letter-spacing: -0.02em;
    }

    .math-badge {
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.25rem 0.625rem;
      border-radius: var(--radius-full);
      background: rgba(99, 102, 241, 0.15);
      color: #818cf8;
      border: 1px solid rgba(99, 102, 241, 0.3);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .subtitle {
      font-size: 0.875rem;
      color: var(--text-muted);
      margin-top: 0.25rem;
      max-width: 680px;
    }

    /* Budget Controller */
    .budget-controller {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      gap: 1.25rem 1.5rem;
      width: 100%;
    }
    .budget-controller small { display:block; font-size:0.78rem; line-height:1.5; color:var(--text-muted); overflow-wrap:anywhere; }
    .budget-controller app-button, .budget-controller .or-validation { grid-column:1 / -1; }
    .budget-controller app-button { justify-self:end; }
    .bc-note { flex: 1 1 100%; margin: 0; font-size: 0.78rem; color: var(--text-subtle); }
    .bc-field { display: flex; flex-direction: column; gap: 0.3rem; min-width: 0; }
    .budget-label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-subtle);
    }
    .budget-input {
      box-sizing: border-box;
      width: 100%;
      max-width: 100%;
      padding: 0.55rem 0.7rem;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      font: inherit;
      font-size: 0.92rem;
      color: var(--text-main);
    }
    .budget-input:focus { outline: none; border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-ring); }
    @media (max-width: 640px) {
      .budget-controller { grid-template-columns:minmax(0,1fr); gap:1rem; }
      .budget-controller app-button { justify-self:stretch; }
      .budget-input { width: 100%; }
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
    }

    .kpi-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      box-shadow: var(--shadow-sm);
      position: relative;
      overflow: hidden;

      &.highlight {
        border-color: rgba(99, 102, 241, 0.4);
        box-shadow: var(--shadow-glow);
      }
    }

    .kpi-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .kpi-label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .kpi-pill {
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-full);
      background: var(--bg-subtle);
      color: var(--text-muted);

      &.success {
        background: rgba(16, 185, 129, 0.15);
        color: #34d399;
      }
      &.info {
        background: rgba(56, 189, 248, 0.15);
        color: var(--brand-coral);
      }
    }

    .kpi-value {
      font-size: 1.75rem;
      font-weight: 800;
      color: var(--text-main);
      letter-spacing: -0.02em;

      &.text-base {
        font-size: 1.25rem;
        color: #10b981;
      }
    }

    .kpi-subtext {
      font-size: 0.75rem;
      color: var(--text-subtle);
    }

    /* Graphs Grid */
    .graphs-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.25rem;

      @media (max-width: 1024px) {
        grid-template-columns: 1fr;
      }
    }

    .graph-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
    }

    .card-title {
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .card-desc {
      font-size: 0.8125rem;
      color: var(--text-muted);
      margin-top: 0.15rem;
    }

    .legend-row {
      display: flex;
      gap: 0.75rem;
      font-size: 0.75rem;
      color: var(--text-subtle);
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;

      &.curve-dot { background: var(--brand-gold); }
      &.current-dot { background: #10b981; }
      &.current-bar-dot { background: #64748b; }
      &.optimal-bar-dot { background: var(--brand-gold); }
    }

    .chart-container {
      width: 100%;
      height: 240px;
    }

    .frontier-svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    /* Reallocation Bars */
    .bars-container {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      margin-top: 0.5rem;
    }

    .channel-realloc-row {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .channel-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .channel-name-group {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .channel-title {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-main);
    }

    .action-pill {
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-full);
      text-transform: uppercase;
      letter-spacing: 0.04em;

      &.scale_up {
        background: rgba(16, 185, 129, 0.15);
        color: #34d399;
      }
      &.scale_down {
        background: rgba(239, 68, 68, 0.15);
        color: #f87171;
      }
      &.maintain {
        background: rgba(99, 102, 241, 0.15);
        color: #818cf8;
      }
    }

    .comparative-bars {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .bar-track {
      height: 20px;
      background: var(--bg-subtle);
      border-radius: var(--radius-sm);
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
    }

    .bar-fill {
      height: 100%;
      border-radius: var(--radius-sm);
      transition: width 0.4s ease;

      &.current {
        background: #475569;
      }
      &.optimal {
        background: linear-gradient(90deg, var(--brand-gold), var(--brand-coral));
      }
    }

    .bar-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .bar-row .bar-track {
      flex: 1 1 auto;
    }
    .bar-value {
      flex: 0 0 auto;
      min-width: 3.5rem;
      text-align: right;
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--text-main);

      &.highlight {
        color: var(--primary);
      }
    }

    /* Directives Section */
    .directives-section {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .section-title {
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .section-subtitle {
      font-size: 0.8125rem;
      color: var(--text-muted);
    }

    .directives-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1rem;
    }

    .directive-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.65rem;

      &.high_impact {
        border-color: rgba(99, 102, 241, 0.5);
        background: linear-gradient(180deg, rgba(99, 102, 241, 0.05) 0%, var(--bg-surface) 100%);
      }
      &.opportunity {
        border-color: rgba(16, 185, 129, 0.4);
      }
      &.efficiency_drain {
        border-color: rgba(239, 68, 68, 0.35);
      }
    }

    .directive-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .directive-type {
      font-size: 0.6875rem;
      font-weight: 700;
      color: var(--text-subtle);
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .lift-pill {
      font-size: 0.6875rem;
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border-radius: var(--radius-full);
    }

    .directive-title {
      font-size: 0.9375rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .directive-desc {
      font-size: 0.8125rem;
      color: var(--text-muted);
      line-height: 1.5;
    }

    /* Table */
    .table-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-lg);
      overflow-x: auto;
    }

    .table-header {
      padding: 1.25rem 1.5rem;
      border-bottom: 1px solid var(--border-subtle);

      h4 {
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-main);
      }
    }

    .or-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 0.875rem;

      th {
        padding: 0.75rem 1.25rem;
        background: var(--bg-subtle);
        color: var(--text-subtle);
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }

      td {
        padding: 0.875rem 1.25rem;
        border-bottom: 1px solid var(--border-subtle);
        color: var(--text-main);
      }
    }

    .platform-cell {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }

    .highlight {
      color: var(--brand-coral);
    }

    .text-success { color: #10b981; }
    .text-danger { color: #ef4444; }

    .loading-state {
      padding: 4rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      color: var(--text-muted);
    }

    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(99, 102, 241, 0.2);
      border-top-color: var(--brand-gold);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `]
})
export class OperationsResearchComponent implements OnInit {
  private readonly http = inject(HttpClient);

  readonly objective = signal<string | null>(null);
  readonly outcomeBasis = signal<string | null>(null);
  readonly targetValue=signal<number|null>(null);
  readonly robustBoundsText = signal<string>('');
  readonly customAllocationText = signal('');
  readonly curveMode = signal<'assumed' | 'fitted'>('fitted');
  readonly targetBudget = signal<number | null>(null);
  readonly saturation = signal<number | null>(null);
  readonly horizon = signal<'daily' | 'per_30_days' | null>(null);
  readonly mode = signal<'exact' | 'at_most' | null>(null);
  readonly minRoas = signal<number | null>(null);
  readonly limitsHorizon = signal<'daily' | 'per_30_days' | null>(null);
  readonly suggestQuery = signal<string>('');
  readonly sugItems = signal<Suggestion[]>([]);
  readonly snapshotId = signal<string>('');
  private solveSeq = 0;
  readonly channels = ['meta', 'google', 'tiktok', 'snapchat'] as const;
  readonly limits = signal<Record<string, { min: number | null; max: number | null }>>({
    meta: { min: null, max: null }, google: { min: null, max: null }, tiktok: { min: null, max: null }, snapchat: { min: null, max: null }
  });
  setLimit(ch: string, k: 'min' | 'max', v: any): void {
    const n = v === '' || v === undefined ? null : v;
    this.limits.update(l => ({ ...l, [ch]: { ...l[ch], [k]: n } }));
  }
  validationErrors(): string[] {
    const e: string[] = [];
    const num = (v: any) => v !== null && v !== undefined && v !== '';
    const b = this.targetBudget();
    if (this.targetValue()!==null && !(Number(this.targetValue())>0)) e.push('القيمة المُبلَّغ عنها المستهدفة يجب أن تكون موجبة.');
    if (num(b) && !(Number(b) > 0)) e.push('يجب أن تكون الميزانية أكبر من 0.');
    if (this.robustBoundsText().trim()) {
      try { const c=JSON.parse(this.robustBoundsText()); if (!c || Array.isArray(c) || typeof c!=='object' || !Object.keys(c).length || Object.values(c).some(v=>typeof v!=='number' || !Number.isFinite(v) || v<0 || v>=1)) e.push('حدود المقياس المتينة يجب أن تكون كسوراً رقمية في [0,1)، واحدة لكل قناة.'); }
      catch {e.push('حدود المقياس المتينة يجب أن تكون JSON صالحاً.');}
    }
    if (this.customAllocationText().trim()) {
      try {
        const c=JSON.parse(this.customAllocationText());
        if (!c || Array.isArray(c) || typeof c!=='object' || !Object.keys(c).length || Object.values(c).some(v=>typeof v!=='number' || !Number.isFinite(v) || v<0)) e.push('التوزيع المخصص يجب أن يكون كائن JSON بمبالغ رقمية غير سالبة.');
      } catch { e.push('التوزيع المخصص يجب أن يكون JSON صالحاً.'); }
    }
    if (this.curveMode() === 'assumed' && num(this.saturation()) && !(Number(this.saturation()) > 1 && Number(this.saturation()) <= 20)) e.push('مضاعف التشبع يجب أن يكون أكبر من 1 ولا يزيد عن 20.');
    if (num(this.minRoas()) && this.mode() !== 'at_most') e.push('أدنى ROAS حدي يُستخدم فقط مع وضع الميزانية "at most". امسحه أو اختر at most.');
    if (this.mode() === 'at_most' && !(Number(this.minRoas()) > 0)) e.push('وضع الميزانية "at most" يحتاج أدنى ROAS حدي أكبر من 0.');
    if (this.limitsHorizon()) {
      let sumMin = 0;
      let anyLimit = false;
      for (const ch of this.channels) {
        const { min, max } = this.limits()[ch];
        if (num(min)) { anyLimit = true; if (!(Number(min) >= 0)) e.push(ch + ': الحد الأدنى لا يمكن أن يكون سالباً.'); else sumMin += Number(min); }
        if (num(max)) { anyLimit = true; if (!(Number(max) > 0)) e.push(ch + ': الحد الأقصى يجب أن يكون أكبر من 0.'); }
        if (num(min) && num(max) && Number(min) > Number(max)) e.push(ch + ': الحد الأدنى أكبر من الأقصى.');
        if (num(min) && num(b) && this.horizon() === this.limitsHorizon() && Number(min) > Number(b)) e.push(ch + ': الحد الأدنى يتجاوز الميزانية.');
      }
      if (!anyLimit) e.push('أدخل حداً أدنى أو أقصى واحداً على الأقل، أو اختر "بلا حدود".');
      if (num(b) && this.horizon() === this.limitsHorizon() && sumMin > Number(b)) e.push('مجموع الحدود الدنيا للقنوات يتجاوز الميزانية.');
    }
    return e;
  }
  readonly isLoading = signal<boolean>(false);
  readonly rawData = signal<OperationsResearchData | null>(null);
  private readonly solvedSig = signal<string | null>(null);
  readonly data = computed(() => (this.solvedSig() === this.inputSig() ? this.rawData() : null));
  inputSig(): string {
    return JSON.stringify([this.objective(),this.outcomeBasis(),this.targetValue(),this.robustBoundsText(),this.customAllocationText(),this.curveMode(), this.targetBudget(), this.horizon(), this.saturation(), this.mode(), this.minRoas(), this.limitsHorizon(), this.limits()]);
  }

  responseMax(chart:any,key:string): number {
    const pts=key==='marginal_return' && chart.model==='power'?chart.points.slice(1):chart.points;
    return Math.max(1,...pts.map((p:any)=>p[key]));
  }
  responsePath(chart:any,key:string): string {
    const pts=chart.points;const maxX=Math.max(1,...pts.map((p:any)=>p.spend));
    // Power derivative at zero is singular. Plot from first positive spend, never a fabricated finite zero slope.
    const valid=key==='marginal_return' && chart.model==='power'?pts.slice(1):pts;
    const maxY=Math.max(1,...valid.map((p:any)=>p[key]));
    return valid.map((p:any,i:number)=>`${i?'L':'M'}${50+520*p.spend/maxX},${185-150*p[key]/maxY}`).join(' ');
  }
  responseSupportX(chart:any,x:number):number {return 50+520*Math.min(x,chart.points[20].spend)/Math.max(1,chart.points[20].spend);}

  readonly replayMessage=signal('');
  readonly backtest = signal<any>(null);
  readonly pacing = signal<any>(null);
  readonly pacingLoading = signal(false);
  runPacing(): void {
    const d = this.data();
    const recs: any[] = d?.channel_allocations ?? [];
    const channels = recs.filter(r => (r.optimal_spend ?? 0) > 0).map(r => ({ channel: r.channel, budget: r.optimal_spend, daily_cap: r.optimal_spend / 14 * 2 }));
    if (!channels.length) { this.pacing.set({ status: 'no_recommendation', reason: 'شغّل التحسين أولاً؛ الوتيرة تخطط للميزانيات الموصى بها.' }); return; }
    this.pacingLoading.set(true);
    this.pacing.set(null);
    this.http.post<any>('/api/v1/analytics/optimization-pacing', { days: 14, channels }).subscribe({
      next: r => { this.pacingLoading.set(false); this.pacing.set(r?.data ?? null); },
      error: e => { this.pacingLoading.set(false); this.pacing.set({ status: 'error', reason: e.error?.message || 'مخطط الوتيرة غير متاح.' }); },
    });
  }
  readonly backtestLoading = signal(false);
  runBacktest(): void {
    this.backtestLoading.set(true);
    this.backtest.set(null);
    this.http.post<any>('/api/v1/analytics/optimization-backtest', { evaluation_days: 7 }).subscribe({
      next: r => { this.backtestLoading.set(false); this.backtest.set(r?.data ?? null); },
      error: e => { this.backtestLoading.set(false); this.backtest.set({ status: 'error', reason: e.error?.message || 'الاختبار الرجعي غير متاح.' }); },
    });
  }
  replayRun(id:number): void {
    this.replayMessage.set('جارٍ فحص المنحنيات المُلاءمة المؤرشفة...');
    this.http.post<any>(`/api/v1/analytics/optimization-runs/${id}/replay`,{}).subscribe({next:r=>this.replayMessage.set(`يطابق نتيجة الأساس المؤرشفة: ${r.data.matches_archived_base_result}. أقصى فرق في التوزيع: ${r.data.max_allocation_delta}. ${r.data.note}`),error:e=>this.replayMessage.set(e.error?.message || 'إعادة التشغيل غير متاحة.')});
  }

  ngOnInit(): void {
    this.solveOptimization();
  }

  solveOptimization(): void {
    if (this.validationErrors().length) { return; }
    this.replayMessage.set('');
    this.isLoading.set(true);
    this.solvedSig.set(this.inputSig());
    const params = new URLSearchParams();
    if (this.targetValue()) params.set('target_reported_value',String(this.targetValue()));
    if (this.targetBudget()) params.set('budget', String(this.targetBudget()));
    if (this.horizon()) params.set('budget_horizon', this.horizon()!);
    if (this.robustBoundsText().trim()) {
      try { const bounds=JSON.parse(this.robustBoundsText());for (const [k,v] of Object.entries(bounds)) params.set('robust_bounds['+k+']',String(v)); }
      catch { this.isLoading.set(false);return; }
    }
    params.set('curve_mode', this.curveMode());
    if (this.objective()) params.set('objective',this.objective()!);
    if (this.outcomeBasis()) params.set('outcome_basis',this.outcomeBasis()!);
    if (this.customAllocationText().trim()) {
      try { const custom=JSON.parse(this.customAllocationText()); for (const [k,v] of Object.entries(custom)) params.set('custom_allocation['+k+']',String(v)); }
      catch { this.isLoading.set(false); return; }
    }
    if (this.curveMode() === 'assumed' && this.saturation()) params.set('saturation_multiplier', String(this.saturation()));
    if (this.mode()) params.set('budget_mode', this.mode()!);
    if (this.mode() === 'at_most' && this.minRoas()) params.set('min_marginal_roas', String(this.minRoas()));
    if (this.limitsHorizon()) {
      params.set('channel_limits_horizon', this.limitsHorizon()!);
      for (const ch of this.channels) {
        const l = this.limits()[ch];
        if (l.min !== null && l.min !== undefined && String(l.min) !== '') params.set('channel_limits[' + ch + '][min]', String(l.min));
        if (l.max !== null && l.max !== undefined && String(l.max) !== '') params.set('channel_limits[' + ch + '][max]', String(l.max));
      }
    }
    const query = params.toString();
    const mine = ++this.solveSeq;
    this.http.get<{ success: boolean; data: OperationsResearchData; suggestions?: Suggestion[]; snapshot_id?: string }>('/api/v1/analytics/operations-research?' + query)
      .subscribe({
        next: res => {
          // Only the newest solve may write: an older answer must not replace a newer result or its inputs.
          if (mine !== this.solveSeq) return;
          this.isLoading.set(false);
          if (res?.success && res.data) {
            this.rawData.set(res.data);
            this.sugItems.set(Array.isArray(res.suggestions) ? res.suggestions : []);
            this.snapshotId.set(res.snapshot_id ?? '');
            this.suggestQuery.set(query);
          } else {
            this.rawData.set({ status: 'insufficient_data', status_message: 'لم تُرجع خدمة التحليل بيانات، لذلك لا تُعرض أرقام.' } as OperationsResearchData);
            this.sugItems.set([]); this.snapshotId.set('');
          }
        },
        error: () => {
          if (mine !== this.solveSeq) return;
          this.isLoading.set(false);
          this.rawData.set({ status: 'insufficient_data', status_message: 'لم تستجب خدمة التحليل بشكل صحيح، لذلك لا تُعرض أرقام.' } as OperationsResearchData);
          this.sugItems.set([]); this.snapshotId.set('');
        }
      });
  }

  getMaxFrontierRevenue(): number {
    const pts = this.data()?.frontier_curve || [];
    if (!pts.length) return 50000;
    return Math.max(...pts.map(p => p.expected_revenue)) * 1.05;
  }

  getMaxFrontierBudget(): number {
    const pts = this.data()?.frontier_curve || [];
    if (!pts.length) return 30000;
    return Math.max(...pts.map(p => p.budget));
  }

  getPointX(budget: number): number {
    const maxB = this.getMaxFrontierBudget();
    return 60 + (budget / maxB) * 500;
  }

  getPointY(rev: number): number {
    const maxR = this.getMaxFrontierRevenue();
    return 200 - (rev / maxR) * 175;
  }

  getFrontierLinePath(): string {
    const pts = this.data()?.frontier_curve || [];
    if (!pts.length) return '';
    return pts.map((p, idx) => (idx === 0 ? 'M ' : 'L ') + this.getPointX(p.budget) + ' ' + this.getPointY(p.expected_revenue)).join(' ');
  }

  getFrontierAreaPath(): string {
    const pts = this.data()?.frontier_curve || [];
    if (!pts.length) return '';
    const line = this.getFrontierLinePath();
    const lastX = this.getPointX(pts[pts.length - 1].budget);
    const firstX = this.getPointX(pts[0].budget);
    return line + ' L ' + lastX + ' 200 L ' + firstX + ' 200 Z';
  }

  getBarPercent(spend: number): number {
    const max = ((this.targetBudget() ?? 0) * 0.7) || 10000;
    return Math.min(100, Math.max(5, (spend / max) * 100));
  }
}
