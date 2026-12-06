import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-decision-review',standalone:true,imports:[CommonModule,TPipe],template:`
<section><h4>{{ 'lab.structured_simulation_review' | t }}</h4>
@if(review()?.snapshot_id===snapshot() && review()?.status==='computed_simulation_review'){
<p>{{ 'lab.decision_state' | t }} {{review().decision_state}}. {{review().decision_state_reason}}{{ 'lab.this_is_a_model_review_queue_not_a_recommendatio' | t }}</p>
<p>{{ 'lab.objective' | t }} {{review().objective}}{{ 'lab.target_policy_f81fda' | t }} {{review().target_optimization || 'not applicable'}}. {{review().candidate_count}} {{ 'lab.changed_allocation_candidates_in_declared_variab' | t }}</p>
@for(item of review().items;track item.id){<details><summary>{{item.entity.platform}} / {{item.entity.entity_level}} / {{item.entity.entity_id}}{{ 'lab.simulation_budget_difference' | t }}</summary>
<p>{{ 'lab.model' | t }} {{item.model.name}} / {{item.model.version || 'version unavailable'}}{{ 'lab.confidence_probability_severity_and_priority_are' | t }} {{item.action.type}}{{ 'lab.no_operational_approval' | t }}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.operand' | t }}</th><th>{{ 'lab.value' | t }}</th><th>{{ 'lab.type' | t }}</th></tr></thead><tbody>
<tr><th>{{ 'lab.recorded_spend' | t }}{{review().currency}})</th><td>{{item.observed.value_exact ?? ('lab.unavailable' | t)}}</td><td>{{ 'lab.actual' | t }}</td></tr>
<tr><th>{{ 'lab.no_change_budget' | t }}{{review().currency}})</th><td>{{item.baseline.value_exact}}</td><td>{{ 'lab.scenario_exact_budget' | t }}</td></tr>
<tr><th>{{ 'lab.proposed_budget' | t }}{{review().currency}})</th><td>{{item.proposed.value_exact}}</td><td>{{ 'lab.scenario_exact_budget' | t }}</td></tr>
<tr><th>{{ 'lab.budget_change' | t }}{{review().currency}})</th><td>{{item.budget_change_exact}}</td><td>{{ 'lab.exact_difference' | t }}</td></tr>
<tr><th>{{ 'lab.relative_change_not_percent' | t }}</th><td>{{fraction(item.budget_change_fraction_exact)}}</td><td>{{ 'lab.exact_fraction_undefined_at_zero_baseline' | t }}</td></tr>
<tr><th>{{ 'lab.no_change_modeled_response' | t }}{{item.expected_impact.unit}})</th><td>{{item.expected_impact.baseline_response_approximate ?? ('lab.unavailable' | t)}}</td><td>{{ 'lab.scenario_approximate' | t }}</td></tr>
<tr><th>{{ 'lab.proposed_modeled_response' | t }}{{item.expected_impact.unit}})</th><td>{{item.expected_impact.proposed_response_approximate ?? ('lab.unavailable' | t)}}</td><td>{{ 'lab.scenario_approximate' | t }}</td></tr>
<tr><th>{{ 'lab.modeled_response_change' | t }}{{item.expected_impact.unit}})</th><td>{{item.expected_impact.change_approximate ?? ('lab.unavailable' | t)}}</td><td>{{ 'lab.not_causal_lift_or_a_guaranteed_improvement' | t }}</td></tr>
</tbody></table></div>
<p>{{ 'lab.evidence' | t }} {{item.evidence.allocation_pointer}}{{ 'lab.independent_check' | t }} {{item.evidence.independent_check_pointer}}{{ 'lab.certificate' | t }} {{item.evidence.certificate_pointer}}{{ 'lab.these_address_this_frozen_snapshot' | t }}</p>
</details>}
@for(limit of review().limits;track limit){<p>{{limit}}</p>}
}@else{<p>{{ 'lab.unavailable_281211' | t }} {{review()?.reason || 'checked same-snapshot no-change and optimized evidence required'}}{{ 'lab.no_budget_recommendation_priority_or_probability' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}details{margin:12px 0}summary{cursor:pointer}.scroll{overflow:auto;max-width:100%}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}`]})
export class FrozenDecisionReviewComponent{
  private readonly i18n=inject(I18nService);
readonly review=input<any>(null);readonly snapshot=input('');fraction(v:any):string{return v?.denominator?`${v.numerator} / ${v.denominator}`:this.i18n.t('lab.unavailable_zero_baseline');}}
