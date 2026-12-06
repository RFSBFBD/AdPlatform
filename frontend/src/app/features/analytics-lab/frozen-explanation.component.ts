import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-explanation',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.computed_explanation_references' | t }}</h4><p>{{ 'lab.fixed_computed_facts_not_an_external_ai_answer_e' | t }}</p>
@if(explanation()?.snapshot_id===snapshot() && explanation()?.status==='computed_reference_facts'){
<details><summary>{{ 'lab.inspect_computed_facts_and_their_evidence_pointe' | t }}</summary><p>{{ 'lab.each_pointer_addresses_the_archived_six_block_an' | t }}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.fact' | t }}</th><th>{{ 'lab.type_precision' | t }}</th><th>{{ 'lab.computed_value' | t }}</th><th>{{ 'lab.unit' | t }}</th><th>{{ 'lab.evidence_pointer' | t }}</th></tr></thead><tbody>@for(fact of explanation().facts;track fact.id){<tr><th>{{fact.label}}</th><td>{{fact.type}} / {{fact.precision}}</td><td>{{fact.status==='unavailable'?('lab.unavailable' | t):display(fact.value)}}</td><td>{{fact.unit || 'not applicable'}}</td><td>{{fact.pointer}}</td></tr>}</tbody></table></div>
@for(limit of explanation().limits;track limit){<p>{{limit}}</p>}
</details>
}@else{<p>{{ 'lab.unavailable_same_snapshot_computed_explanation_r' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}tbody th{white-space:normal;min-width:130px;max-width:180px;overflow-wrap:anywhere}summary{cursor:pointer}`]})
export class FrozenExplanationComponent{
  private readonly i18n=inject(I18nService);

 readonly explanation=input<any>(null);readonly snapshot=input('');
 display(value:any):string{return typeof value==='object'?JSON.stringify(value):String(value);}
}
