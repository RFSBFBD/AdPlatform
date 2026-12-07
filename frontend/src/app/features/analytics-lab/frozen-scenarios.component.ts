import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-scenarios',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.frozen_scenario_comparison' | t }}</h4>
<p>{{ 'lab.actual_recorded_totals_remain_separate_above_the' | t }}</p>
@if(incidence()?.snapshot_id===snapshot() && incidence()?.status==='computed_atomic_membership'){
<details><summary>{{ 'lab.atomic_budget_membership_and_derived_platform_to' | t }}</summary><p>{{ 'lab.atomic_level' | t }} {{incidence().atomic_entity_level}}{{ 'lab.platform_totals_partition_atomic_budgets_and_are' | t }}</p>
@for(item of incidence().scenarios | keyvalue;track item.key){<p>{{item.key}}: {{row(item.value).status}}</p>@if(row(item.value).status==='derived_checked_atomic_rollups'){<div class="scroll"><table><thead><tr><th>{{ 'lab.declared_platform' | t }}</th><th>{{ 'lab.atomic_members' | t }}</th><th>{{ 'lab.exact_derived_spend' | t }}{{currency()}})</th></tr></thead><tbody>@for(entry of row(item.value).platform_spend_exact | keyvalue;track entry.key){<tr><td>{{entry.key}}</td><td>{{incidence().platform_membership[key(entry.key)].join(', ')}}</td><td>{{entry.value}}</td></tr>}</tbody></table></div><p>{{ 'lab.exact_partition_sum' | t }} {{row(item.value).platform_partition_sum_exact}} {{currency()}}{{ 'lab.matches_independently_checked_atomic_total' | t }} {{row(item.value).matches_checked_total}}.</p>}}
@for(limit of incidence().limits;track limit){<p>{{limit}}</p>}
</details>}
@if(chart()?.snapshot_id===snapshot()){@for(reference of chart()?.reference_availability | keyvalue;track reference.key){<p>{{reference.key}}: {{row(reference.value).status}}. {{row(reference.value).reason}} {{row(reference.value).limits}}</p>}}
@if(chart()?.snapshot_id===snapshot() && chart()?.modeled_scenarios?.length){
<div class="scroll"><table><thead><tr><th>{{ 'lab.scenario' | t }}</th><th>{{ 'lab.independent_check_b86860' | t }}</th><th>{{ 'lab.exact_modeled_spend' | t }}{{currency()}})</th><th>{{ 'lab.approximate_modeled_response_5246b5' | t }}{{responseUnit()}})</th></tr></thead><tbody>@for(scenario of chart().modeled_scenarios;track scenario.name){<tr><th>{{scenario.name}}</th><td>{{scenario.check_status}}</td><td>{{scenario.spend_exact ?? ('lab.unavailable' | t)}}</td><td>{{scenario.check_status==='checked' ? (scenario.response_approximate ?? ('lab.unavailable' | t)) : ('lab.withheld_scenario_rejected' | t)}}</td></tr>}</tbody></table></div>
<p>{{ 'lab.exact_spend_is_accounting_over_proposed_allocati' | t }}</p>
@for(entry of chart().modeled_scenarios;track entry.name){<details><summary>{{entry.name}} {{ 'lab.allocation_operands' | t }} {{entry.check_status}}</summary><p>{{entry.reference_policy}} {{entry.reference_limits}}</p><div class="scroll"><table><thead><tr><th>{{ 'lab.variable' | t }}</th><th>{{ 'lab.exact_proposed_budget' | t }}{{currency()}})</th></tr></thead><tbody>@for(allocation of entry.allocation | keyvalue;track allocation.key){<tr><td>{{allocation.key}}</td><td>{{allocation.value}}</td></tr>}</tbody></table></div></details>}
@if(chart().comparison?.snapshot_id===snapshot()){
<p>{{chart().comparison.limits}}</p>
@for(entry of chart().comparison.comparisons | keyvalue;track entry.key){<details><summary>{{ 'lab.optimized_versus' | t }} {{entry.key}}: {{row(entry.value).status}}</summary>
@if(row(entry.value).status==='compared_frozen_model_scenarios'){
<p>{{row(entry.value).reference_policy}} {{row(entry.value).reference_limits}}</p><p>{{ 'lab.same_total_modeled_spend' | t }} {{row(entry.value).same_total_spend}}{{ 'lab.target_policy' | t }} {{row(entry.value).target_optimization || 'not applicable'}}{{ 'lab.a_minimum_spend_target_can_reduce_response_delib' | t }}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.operand' | t }}</th><th>{{ 'lab.baseline' | t }}</th><th>{{ 'lab.optimized' | t }}</th><th>{{ 'lab.change' | t }}</th><th>{{ 'lab.relative_fraction_not_percent' | t }}</th></tr></thead><tbody>
<tr><th>{{ 'lab.exact_spend_cd00b9' | t }}{{currency()}})</th><td>{{row(entry.value).baseline_spend_exact}}</td><td>{{row(entry.value).candidate_spend_exact}}</td><td>{{row(entry.value).spend_change_exact}}</td><td>{{fraction(row(entry.value).spend_change_fraction_exact)}}</td></tr>
<tr><th>{{ 'lab.approximate_response' | t }}{{responseUnit()}})</th><td>{{row(entry.value).baseline_response_approximate}}</td><td>{{row(entry.value).candidate_response_approximate}}</td><td>{{row(entry.value).response_change_approximate}}</td><td>{{row(entry.value).response_change_fraction_approximate ?? ('lab.undefined_zero_baseline' | t)}}</td></tr>
</tbody></table></div>
<p>{{ 'lab.exact_l1_budget_movement' | t }} {{row(entry.value).allocation_l1_change_exact}} {{currency()}}{{ 'lab.not_a_stability_probability_unequal_spend_compar' | t }}</p>
}@else{<p>{{row(entry.value).reason}}{{ 'lab.no_baseline_estimate_substituted' | t }}</p>}
</details>}
}
}@else{<p>{{ 'lab.unavailable_checked_same_snapshot_model_scenario' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}details{margin:12px 0}summary{cursor:pointer}`]})
export class FrozenScenariosComponent{
  private readonly i18n=inject(I18nService);

 readonly incidence=input<any>(null);readonly chart=input<any>(null);readonly snapshot=input('');readonly currency=input('');readonly responseUnit=input('');
 key(value:any):string{return String(value);}
 row(value:any):any{return value;}
 fraction(value:any):string{return value?.numerator!==undefined&&value?.denominator!==undefined?`${value.numerator}/${value.denominator}`:this.i18n.t('lab.undefined_zero_baseline');}
}
