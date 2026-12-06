import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-sensitivity',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.frozen_stress_and_budget_sensitivity' | t }}</h4>
<p>{{ 'lab.scenario_assumptions_not_confidence_probability' | t }}</p>
@if(sensitivity()?.snapshot_id===snapshot()){
<p>{{ 'lab.budget_cap_sensitivity' | t }} {{sensitivity().status}}{{ 'lab.frozen_response_models_no_refit_all_other_constr' | t }}</p>
@for(item of sensitivity().scenarios;track $index){<details><summary>{{ 'lab.budget_cap_multiplier' | t }} {{item.scale}}: {{item.status}}</summary>
<p>{{ 'lab.exact_shocked_cap' | t }} {{item.budget_cap_exact ?? ('lab.unavailable' | t)}} {{currency()}}. {{item.reason}}</p>
<p>{{ 'lab.original_optimized_allocation_under_shocked_cons' | t }} {{item.fixed_allocation_check?.status || 'Unavailable'}}{{ 'lab.this_is_a_fixed_allocation_feasibility_check_not' | t }}</p>
<p>{{ 'lab.reoptimized_allocation_check' | t }} {{item.reoptimized?.check?.status || 'Unavailable'}}{{ 'lab.exact_spend_13ac00' | t }} {{item.reoptimized?.check?.spend_exact ?? ('lab.unavailable' | t)}} {{currency()}}{{ 'lab.approximate_modeled_response' | t }} {{item.reoptimized?.check?.status==='checked' ? item.reoptimized.check.response_approximate : ('lab.withheld' | t)}} {{responseUnit()}}.</p>
<p>{{ 'lab.exact_l1_budget_movement' | t }} {{item.allocation_l1_change_exact ?? ('lab.unavailable' | t)}} {{currency()}}{{ 'lab.not_stability_probability' | t }}</p>
@if(item.reoptimized?.check?.status==='checked'){<div class="scroll"><table><thead><tr><th>{{ 'lab.variable' | t }}</th><th>{{ 'lab.exact_reoptimized_budget' | t }}</th><th>{{ 'lab.exact_change' | t }}</th></tr></thead><tbody>@for(entry of item.reoptimized.allocation | keyvalue;track entry.key){<tr><td>{{entry.key}}</td><td>{{entry.value}}</td><td>{{item.allocation_changes_exact[key(entry.key)] ?? ('lab.unavailable' | t)}}</td></tr>}</tbody></table></div>}
</details>}
@for(limit of sensitivity().limits;track limit){<p>{{limit}}</p>}
}@else{<p>{{ 'lab.budget_sensitivity_unavailable_or_not_requested' | t }}</p>}
@if(primitive()?.snapshot_id===snapshot()){
<p>{{ 'lab.fixed_rate_primitive_scenarios' | t }} {{primitive().status}}{{ 'lab.rate_estimator' | t }} {{primitive().rate_estimator}}{{ 'lab.no_reoptimization_or_response_curve_modification' | t }}</p>
@for(item of primitive().scenarios;track item.index){<details><summary>{{ 'lab.primitive_case' | t }} {{item.index}}: {{item.result.status}}</summary>
@if(item.result.status==='evaluated_assumption_graph' && item.result.snapshot_id===snapshot()){
<p>{{ 'lab.assumption' | t }} {{item.result.assumption}}{{ 'lab.multipliers' | t }} {{item.result.shock_multipliers | json}}{{ 'lab.derived_cpc_cpa_roas_are_not_independent_control' | t }}</p>
<p>Budget, CPM, CPC and CPA use {{currency()}}; value uses the declared outcome value, CTR/CVR/ROAS are unscaled ratios. All displayed operands are exact rational fractions under assumptions, not rounded settlement amounts. Scroll horizontally on narrow screens.</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.primitive_derived_metric' | t }}</th><th>{{ 'lab.exact_baseline_fraction' | t }}</th><th>{{ 'lab.exact_shocked_fraction' | t }}</th></tr></thead><tbody>@for(entry of item.result.baseline | keyvalue;track entry.key){<tr><th>{{entry.key}}</th><td>{{fraction(entry.value)}}</td><td>{{fraction(item.result.changed[key(entry.key)])}}</td></tr>}</tbody></table></div>
}@else{<p>{{item.result.reason || 'Same-snapshot primitive result required'}}{{ 'lab.no_substitute_scenario' | t }}</p>}
</details>}
@for(limit of primitive().limits;track limit){<p>{{limit}}</p>}
}@else{<p>{{ 'lab.primitive_scenarios_unavailable_or_not_requested' | t }} {{primitive()?.reason}}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}details{margin:12px 0}summary{cursor:pointer}`]})
export class FrozenSensitivityComponent{
  private readonly i18n=inject(I18nService);

 readonly sensitivity=input<any>(null);readonly primitive=input<any>(null);readonly snapshot=input('');readonly currency=input('');readonly responseUnit=input('');
 key(value:any):string{return String(value);}
 fraction(value:any):string{return value?.numerator!==undefined&&value?.denominator!==undefined?`${value.numerator}/${value.denominator}`:this.i18n.t('lab.unavailable_undefined_denominator');}
}
