import {Component,input,inject} from '@angular/core';import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-hierarchy',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.declared_budget_hierarchy' | t }}</h4>
@if(hierarchy()?.snapshot_id===snapshot() && hierarchy()?.status==='declared_tree_compiled_to_atomic_sum_constraints'){
<p>{{hierarchy().source_verification}}. Evidence {{hierarchy().evidence_id}}. Parent budgets are exact sums of atomic leaf allocations. They are not additional spend or response variables. Do not sum rows from different levels.</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.declared_node' | t }}</th><th>{{ 'lab.parent' | t }}</th><th>{{ 'lab.atomic_variable' | t }}</th><th>{{ 'lab.minimum' | t }}</th><th>{{ 'lab.maximum' | t }}</th></tr></thead><tbody>@for(node of hierarchy().nodes;track node.id){<tr><th>{{node.id}}</th><td>{{node.parent_id ?? ('lab.root' | t)}}</td><td>{{node.atomic_variable_id ?? ('lab.derived_parent' | t)}}</td><td>{{node.minimum}}</td><td>{{node.maximum}}</td></tr>}</tbody></table></div>
@for(scenario of hierarchy().scenarios | keyvalue;track scenario.key){<details><summary>{{scenario.key}} checked parent/leaf rollups, exact {{currency()}}</summary><div class="scroll"><table><thead><tr><th>{{ 'lab.node' | t }}</th><th>{{ 'lab.derived_exact_budget' | t }}</th></tr></thead><tbody>@for(node of row(scenario.value).node_spend_exact | keyvalue;track node.key){<tr><th>{{node.key}}</th><td>{{node.value}}</td></tr>}</tbody></table></div></details>}
@for(limit of hierarchy().limits;track limit){<p>{{limit}}</p>}
}@else{<p>Unavailable: {{hierarchy()?.reason || 'matching declared tree evidence required'}}. Group membership alone is not verified provider hierarchy.</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}details{margin:12px 0}summary{cursor:pointer}`]})
export class FrozenHierarchyComponent{
  private readonly i18n=inject(I18nService);
readonly hierarchy=input<any>(null);readonly snapshot=input('');readonly currency=input('');row(v:any):any{return v;}}
