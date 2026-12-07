import { SuggestionsComponent, Suggestion } from './suggestions.component';
import { RefreshButtonComponent } from '../refresh/refresh-button.component';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { orBackendText, orCheckLabel, orCheckText } from '../../core/i18n/or-backend';
import { OR_AR, OR_EN } from '../../core/i18n/dict/operations-research';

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
  imports: [CommonModule, FormsModule, ButtonComponent, IconComponent, SuggestionsComponent, RefreshButtonComponent, TPipe],
  template: `
    <div class="or-page">
      <!-- The client's own pull: the decision below is then computed on what just came back. -->
      <app-refresh-button></app-refresh-button>
      <!-- Header -->
      <div class="page-header">
        <div>
          <div class="header-badge-row">
            <h2 class="title">{{ 'or.operations_research_budget_optimizer' | t }}</h2>
            <span class="math-badge">{{ (curveMode() === 'fitted' ? 'or.badge_fitted' : 'or.badge_assumed') | t }}</span>
          </div>
          <p class="subtitle">{{ 'or.compares_budget_splits_using_an_explicit_assumed' | t }}</p>
        </div>

        <div class="budget-controller">
          <div class="bc-field">
            <label class="budget-label" for="or_budget">{{ 'or.budget_amount_profile_currency' | t }}</label>
            <input id="or_budget" type="number" [ngModel]="targetBudget()" (ngModelChange)="targetBudget.set($event)"
              (keyup.enter)="solveOptimization()" min="100" max="500000" step="500" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_horizon">{{ 'or.budget_period' | t }}</label>
            <select id="or_horizon" [ngModel]="horizon()" (ngModelChange)="horizon.set($event)" class="budget-input">
              <option [ngValue]="null">{{ 'or.select' | t }}</option>
              <option value="per_30_days">{{ 'or.per_30_days' | t }}</option>
              <option value="daily">{{ 'or.per_day_x30' | t }}</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_objective">{{ 'or.scenario_objective' | t }}</label>
            <select id="or_objective" class="budget-input" [ngModel]="objective()" (ngModelChange)="objective.set($event)">
              <option [ngValue]="null">{{ 'or.select_objective' | t }}</option>
              <option value="MAXIMIZE_REPORTED_VALUE">{{ 'or.maximize_reported_conversion_value' | t }}</option>
              <option value="MAXIMIZE_REVENUE">{{ 'or.maximize_business_revenue_source_unavailable' | t }}</option>
              <option value="MAXIMIZE_CONVERSIONS">{{ 'or.maximize_business_conversions_unsupported' | t }}</option>
            </select>
            <small>{{ 'or.reported_value_is_attribution_credit_not_profit_' | t }}</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_basis">{{ 'or.outcome_basis' | t }}</label>
            <select id="or_basis" class="budget-input" [ngModel]="outcomeBasis()" (ngModelChange)="outcomeBasis.set($event)">
              <option [ngValue]="null">{{ 'or.select_outcome_basis' | t }}</option>
              <option value="platform_reported_credit">{{ 'or.platform_reported_credit_not_unique_outcomes' | t }}</option>
              <option value="common_business_events">{{ 'or.common_business_events_source_unavailable' | t }}</option>
            </select>
            <small>{{ 'or.selection_records_intent_only_it_does_not_verify' | t }}</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_custom">{{ 'or.optional_custom_allocation_json' | t }}</label>
            <input id="or_custom" class="budget-input" [ngModel]="customAllocationText()" (ngModelChange)="customAllocationText.set($event)" [placeholder]="'or.custom_allocation_placeholder' | t" />
            <small>{{ 'or.example' | t }}<code dir="ltr">{{ 'or.example_allocation' | t }}</code><br />{{ 'or.include_every_modeled_channel_uses_your_selected' | t }}</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_target">{{ 'or.optional_30_day_reported_value_target' | t }}</label>
            <input id="or_target" type="number" min="0" class="budget-input" [ngModel]="targetValue()" (ngModelChange)="targetValue.set($event)" />
            <small>{{ 'or.separate_minimum_spend_scenario_within_your_budg' | t }}</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_robust">{{ 'or.optional_robust_scale_bounds_json' | t }}</label>
            <input id="or_robust" class="budget-input" [ngModel]="robustBoundsText()" (ngModelChange)="robustBoundsText.set($event)" [placeholder]="'or.scale_bounds_placeholder' | t" />
            <small>{{ 'or.example' | t }}<code dir="ltr">{{ 'or.example_bounds' | t }}</code><br />{{ 'or.fractional_error_per_channel_0_to_below_1_indepe' | t }}</small>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_curve" [title]="'or.assumed_you_state_the_response_shape_via_the_sat' | t">{{ 'or.response_curve' | t }}</label>
            <select id="or_curve" [ngModel]="curveMode()" (ngModelChange)="curveMode.set($event)" class="budget-input">
              <option value="fitted">{{ 'or.fitted_from_your_data' | t }}</option>
              <option value="assumed">{{ 'or.assumed_you_set_saturation' | t }}</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_sat" [title]="'or.explicit_assumption_revenue_ceiling_as_a_multipl' | t">{{ 'or.saturation_multiplier_assumption' | t }}</label>
            <input id="or_sat" type="number" [ngModel]="saturation()" (ngModelChange)="saturation.set($event)"
              (keyup.enter)="solveOptimization()" min="1.1" max="20" step="0.1" [placeholder]="(curveMode() === 'fitted' ? 'or.ph_not_used_fitted' : 'or.ph_saturation_example') | t" [disabled]="curveMode() === 'fitted'" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_mode" [title]="'or.exact_spends_the_whole_budget_at_most_may_spend_' | t">{{ 'or.budget_mode' | t }}</label>
            <select id="or_mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)" class="budget-input">
              <option [ngValue]="null">{{ 'or.not_set' | t }}</option>
              <option value="exact">{{ 'or.exact_spend_all' | t }}</option>
              <option value="at_most">{{ 'or.at_most_may_spend_less' | t }}</option>
            </select>
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_minroas" [title]="'or.stop_spending_where_the_marginal_roas_falls_belo' | t">{{ 'or.min_marginal_roas_at_most_only' | t }}</label>
            <input id="or_minroas" type="number" [ngModel]="minRoas()" (ngModelChange)="minRoas.set($event)" [disabled]="mode() !== 'at_most'" min="0.01" step="0.1" [placeholder]="'or.only_with_at_most' | t" class="budget-input" />
          </div>
          <div class="bc-field">
            <label class="budget-label" for="or_lh">{{ 'or.channel_limits_period' | t }}</label>
            <select id="or_lh" [ngModel]="limitsHorizon()" (ngModelChange)="limitsHorizon.set($event)" class="budget-input">
              <option [ngValue]="null">{{ 'or.no_limits' | t }}</option>
              <option value="per_30_days">{{ 'or.per_30_days' | t }}</option>
              <option value="daily">{{ 'or.per_day' | t }}</option>
            </select>
          </div>
          @if (limitsHorizon()) {
            @for (ch of channels; track ch) {
              <div class="bc-field" [attr.data-limits]="ch">
                <span class="budget-label">{{ ch }} min / max</span>
                <div style="display:flex;gap:6px">
                  <input [id]="'or_min_' + ch" type="number" min="0" [placeholder]="'or.min' | t" [ngModel]="limits()[ch].min" (ngModelChange)="setLimit(ch,'min',$event)" class="budget-input" />
                  <input [id]="'or_max_' + ch" type="number" min="0" [placeholder]="'or.max' | t" [ngModel]="limits()[ch].max" (ngModelChange)="setLimit(ch,'max',$event)" class="budget-input" />
                </div>
              </div>
            }
          }
          @if (validationErrors().length) {
            <div class="or-validation" role="alert" style="flex-basis:100%;color:var(--danger);font-size:13px">
              @for (e of validationErrors(); track e) { <div>{{ e }}</div> }
            </div>
          }
          <app-button variant="primary" [loading]="isLoading()" [disabled]="validationErrors().length > 0" (clicked)="solveOptimization()">{{ 'or.solve_model' | t }}</app-button>
          
        </div>
      </div>

      @if (rawData() && !data()) {
        <div class="or-stale" role="status" style="padding:12px;margin:12px 0;border:1px solid var(--warning);border-radius: var(--radius-sm);background:rgba(245,158,11,.1)">
          <strong>{{ 'or.inputs_changed' | t }}</strong>{{ 'or.the_previous_result_is_hidden_because_it_was_com' | t }}</div>
      }
      @if (data() && data()?.status !== 'ok') {
        <div class="or-status" role="status" style="padding:16px;margin:16px 0;border:1px solid var(--warning);border-radius: var(--radius-sm);background:rgba(245,158,11,.1)">
          <strong>{{ statusTitle() }}</strong>
          <p style="margin:6px 0 0">{{ backendText(data()?.status_message) }}</p>
        </div>
      }
      @if (data()?.warnings?.length) {
        <div class="or-warnings" role="note" [aria-label]="'or.warnings_and_excluded_channels' | t" style="padding:12px;margin:12px 0;border-radius: var(--radius-sm);background:rgba(99,102,241,.08);font-size:13px">
          <strong>{{ (data()?.status === 'ok' ? 'or.read_before_using' : 'or.why_no_numbers') | t }}</strong>
          @for (w of data()?.warnings; track w) { <div>{{ backendText(w) }}</div> }
        </div>
      }

      @if (data()?.recommendation_certificate; as rc) {
        <div class="or-cert" role="note" [aria-label]="'or.recommendation_certificate' | t"
             [ngStyle]="{ 'padding': '12px', 'margin': '12px 0', 'border-radius': '8px', 'font-size': '13px', 'border': '1px solid',
              'border-color': rc.verdict === 'certified' ? '#10b981' : (rc.verdict === 'certified_with_caveats' ? '#f59e0b' : '#f87171'),
              'background': rc.verdict === 'certified' ? 'rgba(16,185,129,.08)' : (rc.verdict === 'certified_with_caveats' ? 'rgba(245,158,11,.08)' : 'rgba(248,113,113,.08)') }">
          <strong>{{ 'or.recommendation_certificate' | t }}: {{ (rc.verdict === 'certified' ? 'or.cert_certified' : (rc.verdict === 'certified_with_caveats' ? 'or.cert_caveats' : 'or.cert_not_certified')) | t }}</strong>
          @for (chk of rc.checks; track chk.id) {
            <div>{{ chk.status === 'pass' ? '✓' : (chk.status === 'warn' ? '!' : (chk.status === 'skipped' ? '–' : '✗')) }} {{ checkLabel(chk.id) }}: {{ checkText(chk.id, chk.detail) }}</div>
          }
          @if (rc.caveats?.length) {
            <div style="margin-top:6px"><strong>{{ 'or.caveats' | t }}</strong>
              @for (cv of rc.caveats; track cv) { <div>{{ backendText(cv) }}</div> }
            </div>
          }
          <small>{{ backendText(rc.note) }} {{ 'or.engine' | t }} {{ rc.engine }} v{{ rc.engine_version }}@if (rc.run_id) {, run #{{ rc.run_id }}}.</small>
        </div>
      }
      <section class="or-backtest" style="margin:12px 0;padding:12px;border:1px solid rgba(148,163,184,.35);border-radius: var(--radius-sm);font-size:13px">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <strong>{{ 'or.backtest_model_replay_on_the_last_7_unseen_days' | t }}</strong>
          <button type="button" (click)="runBacktest()" [disabled]="backtestLoading()">{{ (backtestLoading() ? 'or.running' : 'or.run_backtest') | t }}</button>
        </div>
        @if (backtest(); as bt) {
          @if (bt.status === 'ok') {
            <div style="margin-top:8px">
              {{ 'or.bt_modeled_at_actual' | t }} {{ bt.portfolio.modeled_revenue_at_actual_spend | number:'1.0-2' }} {{ 'or.bt_vs_actual_reported' | t }} {{ bt.portfolio.actual_revenue | number:'1.0-2' }}
              (error {{ bt.portfolio.prediction_error_rel === null ? 'n/a' : (bt.portfolio.prediction_error_rel * 100 | number:'1.0-1') + '%' }}).
              At the optimizer's allocation for the same budget: {{ bt.portfolio.modeled_revenue_at_optimal_spend | number:'1.0-2' }}
              (estimated uplift {{ bt.portfolio.opportunity_gain_rel === null ? 'n/a' : (bt.portfolio.opportunity_gain_rel * 100 | number:'1.0-1') + '%' }}).
            </div>
            @for (ch of bt.channels; track ch.channel) {
              <div style="margin-top:4px">{{ ch.channel }} ({{ ch.model }}): spend {{ ch.eval_spend | number:'1.0-2' }}, actual {{ ch.actual_revenue | number:'1.0-2' }}, predicted {{ ch.modeled_revenue_at_actual_spend | number:'1.0-2' }}, error {{ ch.prediction_error_rel === null ? 'n/a' : (ch.prediction_error_rel * 100 | number:'1.0-1') + '%' }}, optimal spend {{ ch.optimal_spend | number:'1.0-2' }}</div>
            }
            @for (ex of bt.excluded; track ex) { <div>Excluded: {{ ex }}</div> }
            @for (cv of bt.caveats; track cv) { <small style="display:block;margin-top:4px">{{ cv }}</small> }
          } @else {
            <p style="margin-top:8px">Backtest abstained: {{ bt.reason || bt.status }}</p>
            @for (ex of bt.excluded; track ex) { <div>{{ ex }}</div> }
          }
        }
      </section>
      @if (pacing(); as pc) {
        <section style="margin:12px 0;padding:12px;border:1px solid rgba(148,163,184,.35);border-radius: var(--radius-sm);font-size:13px">
          <strong>{{ 'or.daily_pacing_plan_next_14_days_cp_sat_proven_opt' | t }}</strong>
          @if (pc.status === 'ok') {
            @for (row of pc.plan | keyvalue; track row.key) {
              <div style="margin-top:6px"><b>{{ row.key }}</b> (total {{ pc.totals[row.key] | number:'1.0-2' }}):
                {{ row.value[0] | number:'1.0-2' }}, {{ row.value[1] | number:'1.0-2' }}, {{ row.value[2] | number:'1.0-2' }}, {{ row.value[3] | number:'1.0-2' }}, {{ row.value[4] | number:'1.0-2' }}, {{ row.value[5] | number:'1.0-2' }}, {{ row.value[6] | number:'1.0-2' }} … (days 1-7 of {{ pc.days }})
              </div>
            }
            <small style="display:block;margin-top:4px">Solver: {{ pc.certificate.solver }} {{ pc.certificate.ortools_version }}, {{ pc.certificate.optimality }}, total deviation {{ pc.certificate.objective_deviation | number:'1.0-2' }}. {{ pc.note }}</small>
          } @else {
            <p style="margin-top:8px">Pacing unavailable: {{ pc.reason || pc.status }}</p>
          }
        </section>
      }
      <button type="button" style="margin:8px 0" (click)="runPacing()" [disabled]="pacingLoading()">{{ (pacingLoading() ? 'or.planning' : 'or.plan_pacing') | t }}</button>
      @if (data()?.status === 'ok' && data()?.solver_certificate; as c) {
        <div class="or-warnings" role="note" style="padding:12px;margin:12px 0;border-radius: var(--radius-sm);background:rgba(16,185,129,.08);font-size:13px">
          <strong>{{ 'or.solver_check_passed' | t }}</strong>
          <div>Budget gap {{ c.budget_residual | number:'1.0-8' }} (allowed {{ c.budget_tolerance | number:'1.0-8' }}); optimality gap {{ c.stationarity_residual | number:'1.0-10' }} (allowed {{ c.stationarity_tolerance | number:'1.0-8' }}); limits respected: {{ c.within_bounds ? 'yes' : 'no' }}.</div>
          <div>{{ c.scope }}</div>
        </div>
      }

      @if (data()?.objective_preflight; as pf) {
        <section class="or-preflight" style="margin:16px 0;padding:16px;border:1px solid var(--text-muted);border-radius: var(--radius-sm);overflow-wrap:anywhere">
          <h3>{{ 'or.objective_and_outcome_basis' | t }}</h3>
          <p>{{ objectiveLabel(pf.selection.objective) }} / {{ basisLabel(pf.selection.outcome_basis) }}</p>
          <p>{{ backendText(pf.reason) }}</p>
          @if (pf.missing_inputs.length) { <p>{{ 'or.missing_inputs' | t }} {{ pf.missing_inputs.join(', ') }}</p> }
          @for (source of pf.source_limitations; track source.source_key) { <p>{{ 'or.source_unverified' | t }} {{ source.source_key.slice(0, 8) }}: {{ source.unverified_dimensions.join(', ') }}</p> }
          <small>{{ backendText(pf.limits) }}</small>
        </section>
      }
      @if (data()?.descriptive_reported_sources; as sources) {
        @if ((sources.groups | keyvalue).length) {
          <section class="or-reported-sources" style="margin:16px 0;padding:16px;border:1px solid var(--text-muted);border-radius: var(--radius-sm);overflow-wrap:anywhere">
            <h3>{{ 'or.source_reported_arithmetic_not_an_allocation' | t }}</h3>
            @for (item of sources.groups | keyvalue; track item.key) {
              <p>{{ item.value.provider }} / {{ 'or.account_word' | t }} {{ item.value.connected_ad_account_id }} / {{ item.value.currency }}:
              @if (item.value.status === 'reported') {
                {{ item.value.platform_reported_conversions | number:'1.0-4' }} {{ 'or.platform_reported_conversions' | t }};
                {{ item.value.platform_reported_conversion_value | number:'1.0-4' }} {{ 'or.reported_conversion_value' | t }}.
              } @else { {{ 'or.withheld' | t }} {{ backendText(item.value.reason) }} }</p>
            }
            <small>{{ backendText(sources.note) }}</small>
          </section>
        }
      }
      @if (data()?.data_quality; as dq) {
        <div class="dq-panel" role="note" [aria-label]="'or.data_quality' | t" style="padding:12px;margin:12px 0;border-radius: var(--radius-sm);background:rgba(148,163,184,.08);font-size:13px">
          <strong>{{ 'or.dq_title' | t }} ({{ dq.window.days }} {{ 'or.days_word' | t }} {{ 'or.window_ending' | t }} {{ dq.window.end }})</strong>
          @if (!dq.portfolio.optimize_allowed) {
            <div class="dq-gate" role="alert" style="margin-top:6px;color:#f87171">
              {{ 'or.optimization_blocked' | t }}: {{ backendText(dq.portfolio.gate_reason) }}
            </div>
          }
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:8px">
            @for (entry of dq.channels | keyvalue; track entry.key) {
              <div class="dq-channel" [attr.data-channel]="entry.key" style="border:1px solid rgba(148,163,184,.25);border-radius: var(--radius-sm);padding:8px 10px;min-width:180px">
                <div><strong>{{ entry.key }}</strong>, {{ 'or.score_word' | t }} {{ entry.value.score }}/100 ({{ entry.value.level }})</div>
                @for (chk of entry.value.checks; track chk.id) {
                  @if (chk.status !== 'pass') {
                    <div style="color:var(--warning);margin-top:4px">{{ checkText(chk.id, chk.detail) }}</div>
                  }
                }
              </div>
            }
            <div class="dq-channel" data-channel="portfolio" style="border:1px solid rgba(148,163,184,.25);border-radius: var(--radius-sm);padding:8px 10px;min-width:180px">
              <div><strong>{{ 'or.portfolio' | t }}</strong>, {{ dq.portfolio.score === null ? ('or.no_score' | t) : dq.portfolio.score + '/100' }}; {{ 'or.optimization_threshold' | t }} {{ dq.portfolio.threshold }}/100</div>
            </div>
          </div>
        </div>
      }

      @if (data()) { <app-suggestions [items]="sugItems()" [snapshotId]="snapshotId()" [query]="suggestQuery()"></app-suggestions> }

      <!-- Key KPI Cards -->
      @if (data()?.status === 'ok') {
        <div class="typing-legend" role="note" style="font-size: var(--fs-2);color:var(--text-subtle);margin:8px 0">
          <span class="type-badge observed" style="border:1px solid var(--success);border-radius: var(--radius-sm);padding:1px 6px;margin-inline-end:6px">{{ 'or.observed' | t }}</span>{{ 'or.measured_from_your_platform_data_actual' | t }}<span class="type-badge scenario" style="border:1px solid var(--brand-gold);border-radius: var(--radius-sm);padding:1px 6px;margin:0 6px 0 12px">{{ 'or.scenario' | t }}</span>{{ 'or.computed_under_the_stated_curve_an_estimate_not_' | t }}</div>
        <div class="kpi-grid">
          <!-- Total Optimal Revenue -->
          <div class="kpi-card highlight">
            <div class="kpi-header">
              <span class="kpi-label">Scenario Revenue ({{ curveMode() }} curve)</span>
              <span class="kpi-pill success">{{ data()!.revenue_gain_delta >= 0 ? '+' : '' }}{{ data()!.revenue_gain_percentage }}% vs same-spend mix</span>
            </div>
            <div class="kpi-value">{{ data()!.optimal_total_revenue | number:'1.0-0' }}</div>
            <div class="kpi-subtext">
              Reallocation effect: {{ data()!.revenue_gain_delta >= 0 ? '+' : '' }}{{ data()!.revenue_gain_delta | number:'1.0-0' }} against your current mix at the same total spend ({{ data()?.comparison?.reference_spend | number:'1.0-0' }}).
              Versus the observed 30 days: spend {{ (data()?.comparison?.spend_change_vs_observed ?? 0) >= 0 ? '+' : '' }}{{ data()?.comparison?.spend_change_vs_observed | number:'1.0-0' }}, revenue {{ (data()?.comparison?.revenue_change_vs_observed ?? 0) >= 0 ? '+' : '' }}{{ data()?.comparison?.revenue_change_vs_observed | number:'1.0-0' }}. Not profit.
            </div>
          </div>

          <!-- Optimal Blended ROAS -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">{{ 'or.optimized_blended_roas' | t }}</span>
              <span class="kpi-pill info">{{ data()!.roas_gain_delta >= 0 ? '+' : '' }}{{ data()!.roas_gain_delta | number:'1.2-2' }}x vs same-spend mix</span>
            </div>
            <div class="kpi-value">{{ data()!.optimal_blended_roas | number:'1.2-2' }}x</div>
            <div class="kpi-subtext">
              Same-spend mix ROAS: {{ data()?.comparison?.baseline_roas_same_spend | number:'1.2-2' }}x. Observed ROAS: {{ data()!.current_blended_roas | number:'1.2-2' }}x
            </div>
          </div>

          <!-- Equilibrium Marginal Return -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">{{ 'or.equilibrium_threshold_lambda' | t }}</span>
              <span class="kpi-pill">Solver optimum ({{ curveMode() }} curve)</span>
            </div>
            <div class="kpi-value">{{ data()!.equilibrium_lambda | number:'1.3-3' }}x</div>
            <div class="kpi-subtext">{{ 'or.marginal_return_equalized_for_interior_channels_' | t }}</div>
          </div>

          <!-- Optimization Solver Status -->
          <div class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">{{ 'or.solver_result' | t }}</span>
              <span class="kpi-pill success">{{ 'or.within_tolerance' | t }}</span>
            </div>
            <div class="kpi-value text-base">{{ 'or.optimal_on_selected_curve' | t }}</div>
            <div class="kpi-subtext">{{ 'or.optimal_only_for_the_selected_response_curve_not' | t }}</div>
          </div>
        </div>

        <!-- Interactive Visual Graphs Stage -->
        <div class="graphs-grid">
          <!-- Graph 1: Convex Efficiency Frontier -->
          @if (data()!.frontier_curve.length) {
          <div class="graph-card">
            <div class="card-header">
              <div>
                <h3 class="card-title">{{ 'or.cross_channel_efficiency_frontier' | t }}</h3>
                <p class="card-desc">{{ 'or.concave_diminishing_returns_curve_showing_revenu' | t }}</p>
              </div>
              <div class="legend-row">
                <span class="legend-item"><span class="dot curve-dot"></span>{{ 'or.optimal_curve' | t }}</span>
                <span class="legend-item"><span class="dot current-dot"></span>{{ 'or.selected_budget_scenario' | t }}</span>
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

                <text x="50" y="225" fill="#64748b" font-size="10">{{ 'or.0_budget' | t }}</text><text x="570" y="225" text-anchor="end" fill="#64748b" font-size="10">{{ getMaxFrontierBudget() | number:'1.0-0' }} budget</text>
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
                <h3 class="card-title">{{ 'or.optimal_budget_reallocation' | t }}</h3>
                <p class="card-desc">Current spend vs scenario allocation ({{ curveMode() }} curve) per platform.</p>
              </div>
              <div class="legend-row">
                <span class="legend-item"><span class="dot current-bar-dot"></span>{{ 'or.actual' | t }}</span>
                <span class="legend-item"><span class="dot optimal-bar-dot"></span>{{ 'or.scenario' | t }}</span>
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
                      {{ c.action === 'SCALE_UP' ? 'Shift +' + c.delta_vs_baseline_percentage + '% vs same-spend mix' : (c.action === 'SCALE_DOWN' ? 'Shift ' + c.delta_vs_baseline_percentage + '% vs same-spend mix' : 'Near current mix') }}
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
              <h3 class="section-title">{{ 'or.algorithmic_decision_directives' | t }}</h3>
              <p class="section-subtitle">{{ 'or.scenario_steps_computed_on_the_selected_curve_no' | t }}</p>
            </div>
          </div>

          <div class="directives-grid">
            @for (rec of data()!.recommendations; track rec.title) {
              <div [class]="'directive-card ' + rec.severity.toLowerCase()">
                <div class="directive-top">
                  <span class="directive-type">{{ rec.type | titlecase }}</span>
                  @if (rec.projected_revenue_lift !== 0) {
                    <span class="lift-pill">{{ rec.projected_revenue_lift > 0 ? '+' : '' }}{{ rec.projected_revenue_lift | number:'1.0-0' }} vs same-spend mix</span>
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
            <h4>{{ 'or.channel_sensitivity_optimization_breakdown' | t }}</h4>
          </div>
          <table class="or-table">
            <thead>
              <tr>
                <th>{{ 'or.advertising_platform' | t }}</th>
                <th>{{ 'or.current_spend' | t }}</th>
                <th>{{ 'or.optimal_spend' | t }}</th>
                <th>{{ 'or.delta_account_currency' | t }}</th>
                <th>{{ 'or.response_model' | t }}</th>
                <th>{{ 'or.current_marginal_roas' | t }}</th>
                <th>{{ 'or.optimal_marginal_roas' | t }}</th>
                <th>{{ 'or.expected_roas' | t }}</th>
                <th style="min-width:160px">{{ 'or.share_vs_same_budget_mix_not_actual_spend' | t }}</th>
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
                    {{ row.model ? row.model : 'assumed' }}
                    @if (row.extrapolates_beyond_support) {
                      <span class="lift-pill" style="margin-inline-start:4px" [title]="'or.the_scenario_spends_outside_the_observed_spend_r' | t">{{ 'or.extrapolated' | t }}</span>
                    }
                  </td>
                  <td>{{ row.marginal_roas_current }}x</td>
                  <td class="font-semibold">{{ row.marginal_roas_optimal }}x</td>
                  <td class="font-semibold">{{ row.optimal_roas }}x</td>
                  <td>
                    <span [class]="'action-pill ' + row.action.toLowerCase()" style="display:inline-block;line-height:1.5;white-space:normal">
                      {{ (row.action === 'SCALE_UP' ? 'or.action_scale_up' : row.action === 'SCALE_DOWN' ? 'or.action_scale_down' : 'or.action_near') | t }}
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (data()?.target_scenario; as target) {
          <section class="table-card target-card" style="padding:20px">
            <h3>{{ 'or.minimum_spend_target_scenario' | t }}</h3>
            @if (target.status === 'ok') {
              <p>30-day target reported value {{ target.target_reported_value | number:'1.2-2' }}. Modeled value {{ target.modeled_conversion_value | number:'1.2-2' }} at spend {{ target.total_spend | number:'1.2-2' }}.</p>
              <p>Certified spend-search gap: {{ target.budget_gap | number:'1.2-6' }}.</p>
              @for (row of target.channels; track row.channel) {<p>{{ row.channel }}: spend {{ row.spend | number:'1.2-2' }}, modeled value {{ row.modeled_conversion_value | number:'1.2-2' }}.</p>}
              <p>{{ target.note }}</p>
            } @else {<p>{{ target.status }}: {{ target.reason }}</p>}
          </section>
        }
        @if (data()?.robust_scenario; as robust) {
          <div class="table-card robust-card" style="padding:20px;margin:20px 0">
            <h3>{{ 'or.box_robust_budget_scenario' | t }}</h3>
            @if (robust.status === 'ok') {
              <p>Nominal reported value: {{ robust.nominal_conversion_value | number:'1.2-2' }}. Joint worst case: {{ robust.worst_case_conversion_value | number:'1.2-2' }}.</p>
              <div style="overflow-x:auto"><table class="or-table"><thead><tr><th>{{ 'or.channel' | t }}</th><th>{{ 'or.scenario_spend' | t }}</th><th>{{ 'or.worst_case_value' | t }}</th><th>{{ 'or.scale_bound' | t }}</th></tr></thead><tbody>
                @for (row of robust.channels; track row.channel) {<tr><td>{{ row.channel }}</td><td>{{ row.spend | number:'1.2-2' }}</td><td>{{ row.worst_case_conversion_value | number:'1.2-2' }}</td><td>{{ row.scale_error_bound | percent }}</td></tr>}
              </tbody></table></div><p style="margin-top:12px">{{ robust.note }}</p>
            } @else { <p>{{ robust.status }}: {{ robust.reason }}</p> }
          </div>
        }

        @if (data()?.response_curve_charts?.length) {
          <section class="response-chart-section">
            <h3>{{ 'or.fitted_response_and_marginal_return_curves' | t }}</h3>
            <p>{{ 'or.scenario_under_equal_daily_spend_over_30_days_da' | t }}</p>
            <div class="graphs-grid">
              @for (chart of data()!.response_curve_charts; track chart.channel) {
                <div class="graph-card">
                  <h4>{{ chart.channel }} · {{ chart.model }}</h4>
                  <p>Spend support {{ chart.support_min | number:'1.0-0' }} to {{ chart.support_max | number:'1.0-0' }}.</p>
                  <svg viewBox="0 0 600 220" style="width:100%;height:220px" role="img" [attr.aria-label]="chart.channel + ' modeled reported value by spend'">
                    <text x="20" y="15" fill="#64748b" font-size="11">Modeled reported value, maximum {{ responseMax(chart,'modeled_value') | number:'1.0-0' }}</text>
                    <line x1="50" y1="185" x2="570" y2="185" stroke="#94a3b8" />
                    <path [attr.d]="responsePath(chart,'modeled_value')" fill="none" stroke="var(--brand-gold)" stroke-width="3" />
                    @if (chart.support_min <= chart.points[20].spend) {<line [attr.x1]="responseSupportX(chart,chart.support_min)" y1="25" [attr.x2]="responseSupportX(chart,chart.support_min)" y2="185" stroke="#f59e0b" stroke-dasharray="4 4" />}
                    @if (chart.support_max <= chart.points[20].spend) {<line [attr.x1]="responseSupportX(chart,chart.support_max)" y1="25" [attr.x2]="responseSupportX(chart,chart.support_max)" y2="185" stroke="#f59e0b" stroke-dasharray="4 4" />}
                    <text x="50" y="205" fill="#64748b" font-size="11">{{ 'or.0_spend' | t }}</text><text x="570" y="205" text-anchor="end" fill="#64748b" font-size="11">{{ chart.points[20].spend | number:'1.0-0' }} spend</text>
                  </svg>
                  <svg viewBox="0 0 600 220" style="width:100%;height:220px" role="img" [attr.aria-label]="chart.channel + ' marginal return by spend'">
                    <text x="20" y="15" fill="#64748b" font-size="11">Marginal value / budget unit, maximum {{ responseMax(chart,'marginal_return') | number:'1.2-2' }}</text>
                    <line x1="50" y1="185" x2="570" y2="185" stroke="#94a3b8" />
                    <path [attr.d]="responsePath(chart,'marginal_return')" fill="none" stroke="#059669" stroke-width="3" />
                    <text x="50" y="205" fill="#64748b" font-size="11">{{ 'or.0_spend' | t }}</text><text x="570" y="205" text-anchor="end" fill="#64748b" font-size="11">{{ chart.points[20].spend | number:'1.0-0' }} spend</text>
                  </svg>
                </div>
              }
            </div>
          </section>
        }

        @if(data()?.sensitivity?.status==='partial') {<div class="source-note">{{ 'or.sensitivity_incomplete_stability_withheld_becaus' | t }}</div>}
        <!-- Deterministic sensitivity (not a probability) -->
        @if (data()?.sensitivity?.status === 'ok'; as hasSens) {
          <div class="sens-panel" role="note" style="padding:12px;margin:12px 0;border-radius: var(--radius-sm);background:rgba(148,163,184,.08);font-size:13px">
            <strong>Stability: {{ data()!.sensitivity!.stability }}</strong>
            <div>Largest share shift under a +/-{{ data()!.sensitivity!.perturbation_percent }}% curve perturbation: {{ data()!.sensitivity!.max_share_shift_pp }} percentage points (stable below {{ data()!.sensitivity!.thresholds_pp?.stable_below }}, moderate below {{ data()!.sensitivity!.thresholds_pp?.moderate_below }}).</div>
            <div style="color:var(--text-subtle);margin-top:4px">{{ data()!.sensitivity!.label }}</div>
          </div>
        }

        <!-- Stress ranges (not prediction intervals) -->
        @if (data()?.stress?.status === 'ok' && data()!.stress!.channels.length) {
          <div class="table-card stress-card">
            <div class="table-header">
              <h4>{{ 'or.stress_range_per_channel' | t }}</h4>
              <p style="font-size: var(--fs-2);color:var(--text-subtle);margin:4px 0 0">{{ data()!.stress!.label }}</p>
            </div>
            <table class="or-table">
              <thead>
                <tr><th>{{ 'or.channel' | t }}</th><th>{{ 'or.scenario_spend' | t }}</th><th>{{ 'or.expected' | t }}</th><th>{{ 'or.best' | t }}</th><th>{{ 'or.worst' | t }}</th><th>{{ 'or.uncertainty_source' | t }}</th></tr>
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
              <h3>{{ 'or.custom_allocation_scenario' | t }}</h3>
              @if (cs.status === 'ok') {
                <p>SCENARIO spend {{ cs.spend | number:'1.0-2' }}, modeled conversion value {{ cs.modeled_conversion_value | number:'1.0-2' }}, modeled ROAS {{ cs.modeled_roas | number:'1.2-2' }}.</p>
                <p>{{ cs.note }}</p>
                @for (c of cs.channels; track c.channel) { <p>{{ c.channel }}: {{ 'or.spend' | t }} {{ c.spend | number:'1.0-2' }}, {{ 'or.modeled_value' | t }} {{ c.modeled_conversion_value | number:'1.0-2' }} {{ c.extrapolates_beyond_support ? ('or.outside_observed_support' | t) : '' }}</p> }
              } @else { <p>{{ cs.status }}: {{ cs.reason }}</p> }
            </section>
          }
        @if (data()?.structured_recommendations?.length) {
          <div class="directives-section struct-recs">
            <div class="section-header">
              <div>
                <h3 class="section-title">{{ 'or.structured_recommendations' | t }}</h3>
                <p class="section-subtitle">{{ 'or.scenario_based_simulation_only_confidence_is_nul' | t }}</p>
              </div>
            </div>
            <div class="directives-grid">
              @for (rec of data()!.structured_recommendations; track rec.id) {
                <div [class]="'directive-card ' + rec.severity.toLowerCase()" [attr.data-rec-id]="rec.id">
                  <div class="directive-top">
                    <span class="directive-type">{{ rec.type | titlecase }}</span>
                    <span class="lift-pill">{{ rec.action.type === 'SIMULATION_ONLY' ? ('or.simulation_only' | t) : rec.action.type }}</span>
                  </div>
                  <h4 class="directive-title">{{ rec.title }}</h4>
                  <p class="directive-desc">{{ rec.description }}</p>
                  <p class="directive-desc" style="font-size: var(--fs-2);color:#94a3b8">
                    ACTUAL spend {{ rec.observed.value | number:'1.0-2' }}. Same-budget mix baseline {{ rec.baseline.value | number:'1.0-2' }}. Scenario spend {{ rec.scenario?.value | number:'1.0-2' }}; change vs same-budget baseline {{ rec.change_percent }}%. Change vs ACTUAL spend {{ rec.change_vs_actual_percent }}%. Model {{ rec.model.name }} v{{ rec.model.version }}. Stability: {{ rec.stability }}.
                    @if (rec.confidence === null) {
                      <span class="conf-reason">Confidence: not available: {{ rec.confidence_reason }}</span>
                    } @else {
                      <span>Confidence: {{ rec.confidence }}</span>
                    }
                  </p>
                </div>
              }
            </div>
          </div>
        }

        <!-- Reproducibility footer -->
        @if (data()?.reproducibility; as rep) {
          <div class="repro-footer" role="contentinfo" style="font-size: var(--fs-2);color:var(--text-muted);margin:16px 0 4px">
            Run #{{ rep.run_id }} · {{ rep.engine }} v{{ rep.engine_version }} · input hash {{ rep.input_hash | slice:0:12 }}… · {{ rep.created_at | date:'yyyy-MM-dd HH:mm':'UTC' }} UTC. Archive: {{ rep.archive_status || 'not available' }}. Replay requires the same engine version.
            <app-button variant="outline" size="sm" (clicked)="replayRun(rep.run_id)">{{ 'or.replay_archived_fitted_base' | t }}</app-button>
            @if (replayMessage()) {<p>{{ replayMessage() }}</p>}
          </div>
        }
      } @else if (isLoading()) {
        <div class="loading-state">
          <div class="spinner"></div>
          <p>{{ 'or.solving_convex_non_linear_optimization_model' | t }}</p>
        </div>
      }
      <details class="method-block">
        <summary>{{ 'or.method_title' | t }}</summary>
        <ul>
          <li>{{ 'or.method_curve' | t }}</li>
          <li>{{ 'or.method_estimate' | t }}</li>
          <li>{{ 'or.method_value' | t }}</li>
          <li>{{ 'or.method_scope' | t }}</li>
          <li>{{ 'or.method_extra' | t }}</li>
        </ul>
      </details>
    </div>
  `,
  styles: [`
    :host{display:block;direction:ltr}

    .method-block{margin:24px 0 8px;padding:12px 14px;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--surface)}
    .method-block summary{cursor:pointer;font-size:var(--fs-3);font-weight:var(--fw-semibold);color:var(--text)}
    .method-block ul{margin:10px 0 0;padding-inline-start:18px;display:grid;gap:6px}
    .method-block li{font-size:var(--fs-2);line-height:1.7;color:var(--text-subtle)}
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
      font-size: var(--fs-6);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
      letter-spacing: -0.02em;
    }

    .math-badge {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      padding: 0.25rem 0.625rem;
      border-radius: var(--radius-full);
      background: rgba(99, 102, 241, 0.15);
      color: var(--info);
      border: 1px solid rgba(99, 102, 241, 0.3);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .subtitle {
      font-size: var(--fs-3);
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
    .budget-controller small { display:block; font-size: var(--fs-2); line-height:1.5; color:var(--text-muted); overflow-wrap:anywhere; }
    .budget-controller app-button, .budget-controller .or-validation { grid-column:1 / -1; }
    .budget-controller app-button { justify-self:end; }
    .bc-note { flex: 1 1 100%; margin: 0; font-size: var(--fs-2); color: var(--text-subtle); }
    .bc-field { display: flex; flex-direction: column; gap: 0.3rem; min-width: 0; }
    .budget-label {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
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
      font-size: var(--fs-4);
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
        box-shadow: var(--shadow-sm);
      }
    }

    .kpi-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .kpi-label {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .kpi-pill {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-full);
      background: var(--bg-subtle);
      color: var(--text-muted);

      &.success {
        background: rgba(16, 185, 129, 0.15);
        color: var(--success);
      }
      &.info {
        background: rgba(56, 189, 248, 0.15);
        color: var(--brand-coral);
      }
    }

    .kpi-value {
      font-size: var(--fs-6);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
      letter-spacing: -0.02em;

      &.text-base {
        font-size: var(--fs-5);
        color: var(--success);
      }
    }

    .kpi-subtext {
      font-size: var(--fs-2);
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
      font-size: var(--fs-4);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
    }

    .card-desc {
      font-size: var(--fs-3);
      color: var(--text-muted);
      margin-top: 0.15rem;
    }

    .legend-row {
      display: flex;
      gap: 0.75rem;
      font-size: var(--fs-2);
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
      &.current-dot { background:var(--success); }
      &.current-bar-dot { background:var(--text-muted); }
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
      font-size: var(--fs-3);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
    }

    .action-pill {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      padding: 0.15rem 0.5rem;
      border-radius: var(--radius-full);
      text-transform: uppercase;
      letter-spacing: 0.04em;

      &.scale_up {
        background: rgba(16, 185, 129, 0.15);
        color: var(--success);
      }
      &.scale_down {
        background: rgba(239, 68, 68, 0.15);
        color: var(--danger);
      }
      &.maintain {
        background: rgba(99, 102, 241, 0.15);
        color: var(--info);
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
        background: var(--text-muted);
      }
      &.optimal {
        background: var(--brand-gold);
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
      text-align: end;
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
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
      font-size: var(--fs-5);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
    }

    .section-subtitle {
      font-size: var(--fs-3);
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
        background: var(--bg-subtle);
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
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      color: var(--text-subtle);
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }

    .lift-pill {
      font-size: var(--fs-2);
      font-weight: var(--fw-semibold);
      padding: 0.15rem 0.5rem;
      background: rgba(16, 185, 129, 0.15);
      color: var(--success);
      border-radius: var(--radius-full);
    }

    .directive-title {
      font-size: var(--fs-4);
      font-weight: var(--fw-semibold);
      color: var(--text-main);
    }

    .directive-desc {
      font-size: var(--fs-3);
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
        font-size: var(--fs-4);
        font-weight: var(--fw-semibold);
        color: var(--text-main);
      }
    }

    .or-table {
      width: 100%;
      border-collapse: collapse;
      text-align: start;
      font-size: var(--fs-3);

      th {
        padding: 0.75rem 1.25rem;
        background: var(--bg-subtle);
        color: var(--text-subtle);
        font-size: var(--fs-2);
        font-weight: var(--fw-semibold);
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

    .text-success { color:var(--success); }
    .text-danger { color:var(--danger); }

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

    /* one status-badge treatment for every pill on the page */
    .kpi-pill, .action-pill, .lift-pill, .type-badge, .math-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      font-size: var(--fs-1);
      font-weight: var(--fw-medium, 500);
      line-height: 1.5;
      color: var(--text-subtle);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-full, 999px);
      box-shadow: none;
    }
  `]
})
export class OperationsResearchComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly i18n = inject(I18nService);

  constructor() { this.i18n.addDict(OR_AR, OR_EN); }

  /** Why the scenario produced no numbers, in the page language. */
  objectiveLabel(code: string | null | undefined): string {
    if (!code) return this.i18n.t('or.no_objective_selected');
    const map: Record<string, string> = {
      MAXIMIZE_REPORTED_VALUE: 'or.maximize_reported_conversion_value',
      MAXIMIZE_REVENUE: 'or.maximize_business_revenue_source_unavailable',
      MAXIMIZE_CONVERSIONS: 'or.maximize_business_conversions_unsupported',
    };
    return map[code] ? this.i18n.t(map[code]) : code;
  }

  basisLabel(code: string | null | undefined): string {
    if (!code) return this.i18n.t('or.no_basis_selected');
    const map: Record<string, string> = {
      platform_reported_credit: 'or.basis_platform_reported_credit',
      common_business_events: 'or.common_business_events_source_unavailable',
    };
    return map[code] ? this.i18n.t(map[code]) : code;
  }

  backendText(value: string | null | undefined): string { return orBackendText(value, this.i18n.lang()); }

  checkLabel(id: string): string { return orCheckLabel(id, this.i18n.lang()); }

  checkText(id: string, detail: string | null | undefined): string { return orCheckText(id, detail, this.i18n.lang()); }

  statusTitle(): string {
    const status = this.data()?.status;
    const key =
      status === 'infeasible' ? 'or.st_infeasible'
        : status === 'constraints_required' ? 'or.st_constraints'
          : status === 'no_allocation' ? 'or.st_no_allocation'
            : status === 'insufficient_data_quality' ? 'or.st_data_quality'
              : 'or.st_no_scenario';
    return this.i18n.t(key);
  }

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
    if (this.targetValue()!==null && !(Number(this.targetValue())>0)) e.push(this.i18n.t('or.msg_target_value_positive'));
    if (num(b) && !(Number(b) > 0)) e.push(this.i18n.t('or.msg_budget_positive'));
    if (this.robustBoundsText().trim()) {
      try { const c=JSON.parse(this.robustBoundsText()); if (!c || Array.isArray(c) || typeof c!=='object' || !Object.keys(c).length || Object.values(c).some(v=>typeof v!=='number' || !Number.isFinite(v) || v<0 || v>=1)) e.push(this.i18n.t('or.msg_robust_bounds_shape')); }
      catch {e.push(this.i18n.t('or.msg_robust_bounds_json'));}
    }
    if (this.customAllocationText().trim()) {
      try {
        const c=JSON.parse(this.customAllocationText());
        if (!c || Array.isArray(c) || typeof c!=='object' || !Object.keys(c).length || Object.values(c).some(v=>typeof v!=='number' || !Number.isFinite(v) || v<0)) e.push(this.i18n.t('or.msg_custom_allocation_shape'));
      } catch { e.push(this.i18n.t('or.msg_custom_allocation_json')); }
    }
    if (this.curveMode() === 'assumed' && num(this.saturation()) && !(Number(this.saturation()) > 1 && Number(this.saturation()) <= 20)) e.push(this.i18n.t('or.msg_saturation_range'));
    if (num(this.minRoas()) && this.mode() !== 'at_most') e.push(this.i18n.t('or.msg_min_roas_atmost_only'));
    if (this.mode() === 'at_most' && !(Number(this.minRoas()) > 0)) e.push(this.i18n.t('or.msg_atmost_needs_min_roas'));
    if (this.limitsHorizon()) {
      let sumMin = 0;
      let anyLimit = false;
      for (const ch of this.channels) {
        const { min, max } = this.limits()[ch];
        if (num(min)) { anyLimit = true; if (!(Number(min) >= 0)) e.push(ch + ': min cannot be negative.'); else sumMin += Number(min); }
        if (num(max)) { anyLimit = true; if (!(Number(max) > 0)) e.push(ch + ': max must be above 0.'); }
        if (num(min) && num(max) && Number(min) > Number(max)) e.push(ch + ': min is above max.');
        if (num(min) && num(b) && this.horizon() === this.limitsHorizon() && Number(min) > Number(b)) e.push(ch + ': minimum exceeds the budget.');
      }
      if (!anyLimit) e.push(this.i18n.t('or.msg_limits_required'));
      if (num(b) && this.horizon() === this.limitsHorizon() && sumMin > Number(b)) e.push(this.i18n.t('or.msg_channel_mins_over_budget'));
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
    if (!channels.length) { this.pacing.set({ status: 'no_recommendation', reason: this.i18n.t('or.msg_run_first') }); return; }
    this.pacingLoading.set(true);
    this.pacing.set(null);
    this.http.post<any>('/api/v1/analytics/optimization-pacing', { days: 14, channels }).subscribe({
      next: r => { this.pacingLoading.set(false); this.pacing.set(r?.data ?? null); },
      error: e => { this.pacingLoading.set(false); this.pacing.set({ status: 'error', reason: e.error?.message || this.i18n.t('or.msg_pacing_unavailable') }); },
    });
  }
  readonly backtestLoading = signal(false);
  runBacktest(): void {
    this.backtestLoading.set(true);
    this.backtest.set(null);
    this.http.post<any>('/api/v1/analytics/optimization-backtest', { evaluation_days: 7 }).subscribe({
      next: r => { this.backtestLoading.set(false); this.backtest.set(r?.data ?? null); },
      error: e => { this.backtestLoading.set(false); this.backtest.set({ status: 'error', reason: e.error?.message || this.i18n.t('or.msg_backtest_unavailable') }); },
    });
  }
  replayRun(id:number): void {
    this.replayMessage.set(this.i18n.t('or.msg_checking_archive'));
    this.http.post<any>(`/api/v1/analytics/optimization-runs/${id}/replay`,{}).subscribe({next:r=>this.replayMessage.set(`Matches archived base result: ${r.data.matches_archived_base_result}. Maximum allocation difference: ${r.data.max_allocation_delta}. ${r.data.note}`),error:e=>this.replayMessage.set(e.error?.message || this.i18n.t('or.msg_replay_unavailable'))});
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
            this.rawData.set({ status: 'insufficient_data', status_message: this.i18n.t('or.msg_service_no_data') } as OperationsResearchData);
            this.sugItems.set([]); this.snapshotId.set('');
          }
        },
        error: () => {
          if (mine !== this.solveSeq) return;
          this.isLoading.set(false);
          this.rawData.set({ status: 'insufficient_data', status_message: this.i18n.t('or.msg_service_bad_response') } as OperationsResearchData);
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
