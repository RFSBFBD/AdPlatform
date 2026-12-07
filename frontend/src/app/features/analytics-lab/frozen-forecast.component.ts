import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-forecast',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.independent_frozen_forecast_evaluation' | t }}</h4>
@if(forecast()?.snapshot_id===snapshot() && forecast()?.status==='evaluated_uncalibrated_forecast'){
<p>{{ 'lab.expected_approximate' | t }} {{forecast().metric}}{{ 'lab.not_actual_delivery_or_a_budget_change_scenario' | t }} {{forecast().source_window}} ({{forecast().timezone}}), {{forecast().history_days}} {{ 'lab.days_selected' | t }} {{forecast().selected}} {{ 'lab.under' | t }} {{forecast().selection_policy}}{{ 'lab.calibration' | t }} {{forecast().calibration}}.</p>
<p>{{ 'lab.candidate_set_includes_last_value_clipped_linear' | t }}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.forecast_date' | t }}</th><th>{{ 'lab.approximate_expected' | t }} {{unit()}}</th><th>{{ 'lab.prediction_interval' | t }}</th></tr></thead><tbody>@for(point of forecast().points;track point.date){<tr><td>{{point.date}}</td><td>{{point.expected_approximate}}</td><td>{{point.interval_kind}}: {{point.interval_reason}}</td></tr>}</tbody></table></div>
@if(forecast().prequential_selection_evaluation;as evaluation){<details class="prequential"><summary>{{ 'lab.later_origin_evaluation_of_adaptive_candidate_se' | t }} {{evaluation.status}}</summary>
<p>{{evaluation.limits}}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.lead_days' | t }}</th><th>{{ 'lab.later_evaluated_origins' | t }}</th><th>{{ 'lab.approximate_rmse' | t }}</th><th>{{ 'lab.approximate_mae' | t }}</th><th>{{ 'lab.approximate_bias' | t }}</th></tr></thead><tbody>@for(lead of evaluation.evaluation_by_lead;track lead.lead_days){<tr><td>{{lead.lead_days}}</td><td>{{lead.evaluated_origins}}</td><td>{{lead.rmse_approximate}}</td><td>{{lead.mae_approximate}}</td><td>{{lead.bias_prediction_minus_actual_approximate}}</td></tr>}</tbody></table></div>
<div class="scroll"><table><thead><tr><th>{{ 'lab.train_through' | t }}</th><th>{{ 'lab.selection_outcomes_through' | t }}</th><th>{{ 'lab.completed_prior_origins' | t }}</th><th>{{ 'lab.selected_then' | t }}</th><th>{{ 'lab.later_test_window' | t }}</th></tr></thead><tbody>@for(origin of evaluation.origins;track origin.train_through){<tr><td>{{origin.train_through}}</td><td>{{origin.selection_outcomes_through}}</td><td>{{origin.completed_prior_origins}}</td><td>{{origin.selected}}</td><td>{{origin.test_from}} / {{origin.test_through}}</td></tr>}</tbody></table></div>
</details>}
<details><summary>{{ 'lab.candidate_errors_by_lead_time_and_rolling_origin' | t }}</summary><p>RMSE/MAE/bias use {{unit()}}. Bias sign is prediction minus actual. Different lead times are not silently pooled in this table; candidate selection still uses the stated pooled requested-horizon policy. Errors are not confidence, prediction intervals or future success probabilities. Scroll horizontally for full operands.</p>
@for(candidate of forecast().evaluation_by_lead | keyvalue;track candidate.key){<h5>{{candidate.key}}</h5><div class="scroll"><table><thead><tr><th>{{ 'lab.lead_days' | t }}</th><th>{{ 'lab.evaluated_origins' | t }}</th><th>{{ 'lab.approximate_rmse' | t }}</th><th>{{ 'lab.approximate_mae' | t }}</th><th>{{ 'lab.approximate_bias' | t }}</th></tr></thead><tbody>@for(lead of rows(candidate.value);track lead.lead_days){<tr><td>{{lead.lead_days}}</td><td>{{lead.evaluated_origins}}</td><td>{{lead.rmse_approximate}}</td><td>{{lead.mae_approximate}}</td><td>{{lead.bias_prediction_minus_actual_approximate}}</td></tr>}</tbody></table></div>}
@for(origin of forecast().origins;track origin.train_through){<details><summary>{{ 'lab.train_through' | t }} {{origin.train_through}}, evaluate {{origin.test_from}} {{ 'lab.through' | t }} {{origin.test_through}}</summary><p>{{ 'lab.exact_recorded_outcomes_not_predictions' | t }} {{origin.actual_recorded_exact | json}}.</p><p>{{ 'lab.approximate_train_only_candidate_predictions' | t }} {{origin.predictions | json}}.</p></details>}
</details>
@for(limit of forecast().limits;track limit){<p>{{limit}}</p>}
}@else{<p>{{ 'lab.unavailable_or_unqualified_for_this_frozen_snaps' | t }} {{forecast()?.reason || forecast()?.status || 'not requested'}}{{ 'lab.no_forecast_probability_or_interval_substituted' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}details{margin:12px 0}summary{cursor:pointer}`]})
export class FrozenForecastComponent{
  private readonly i18n=inject(I18nService);

 readonly forecast=input<any>(null);readonly snapshot=input('');readonly unit=input(this.i18n.t('lab.declared_metric_units'));
 rows(value:any):any[]{return Array.isArray(value)?value:[];}
}
