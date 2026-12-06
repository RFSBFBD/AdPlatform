import {Component, effect, inject, input, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-custom-scenario',standalone:true,imports:[CommonModule,FormsModule,TPipe],template:`
<section><h4>{{ 'lab.try_a_custom_frozen_allocation' | t }}</h4><p>{{ 'lab.evaluate_budget_strings_against_this_archive_s_o' | t }}</p>
@if(eligible()){
<p>{{ 'lab.currency' | t }} {{stored().evidence.problem.currency}}. Use plain nonnegative decimal strings without separators or exponents. Bounds and target constraints are checked by the server. Every edit clears the previous evaluation.</p>
<div class="scroll"><table class="allocations"><thead><tr><th>{{ 'lab.atomic_entity' | t }}</th><th>{{ 'lab.minimum' | t }}</th><th>{{ 'lab.maximum' | t }}</th><th>{{ 'lab.custom_period_budget' | t }}</th></tr></thead><tbody>
@for(v of stored().evidence.problem.variables;track v.id){<tr><th>{{v.id}}</th><td data-label="Minimum">{{v.minimum}}</td><td data-label="Maximum">{{v.maximum}}</td><td data-label="Custom period budget"><input [attr.aria-label]="'Custom period budget for '+v.id" type="text" inputmode="decimal" [ngModel]="allocation()[v.id]" (ngModelChange)="edit(v.id,$event)" /></td></tr>}
</tbody></table></div><button (click)="evaluate()" [disabled]="busy()">{{busy()?('lab.evaluating_frozen_inputs' | t):('lab.evaluate_custom_allocation' | t)}}</button>
}@else{<p>Unavailable: a checked archived optimization with matching frozen evidence is required. No example allocation is substituted.</p>}
@if(error()){<p role="alert">{{error()}}</p>}
@if(result();as r){<h5>{{r.status}}</h5><p>{{r.reason || r.limits}}</p>
@if(r.custom){<p>{{ 'lab.original_archive_unchanged' | t }} {{!r.stored_archive_changed}}. Operational approval: {{r.operational_approval}}. Snapshot {{r.snapshot_id}}.</p><p>{{ 'lab.check' | t }} {{r.custom.check.status}}. Exact spend {{r.custom.check.spend_exact}} {{stored().evidence.problem.currency}}. Approximate modeled response {{r.custom.check.response_approximate ?? ('lab.unavailable' | t)}} {{stored().evidence.problem.response_unit}}.</p>
@for(reason of r.custom.check.reasons || [];track reason){<p>{{reason}}</p>}
@if(r.custom.check.status==='checked'){<p>{{ 'lab.compared_with_the_checked_optimized_reference_no' | t }}</p><div class="scroll"><table><thead><tr><th>{{ 'lab.scenario' | t }}</th><th>{{ 'lab.exact_spend' | t }}</th><th>{{ 'lab.approximate_modeled_response' | t }}</th></tr></thead><tbody><tr><th>{{ 'lab.custom' | t }}</th><td>{{r.custom.check.spend_exact}}</td><td>{{r.custom.check.response_approximate}}</td></tr><tr><th>{{ 'lab.frozen_optimized' | t }}</th><td>{{r.optimized_reference.check.spend_exact}}</td><td>{{r.optimized_reference.check.response_approximate}}</td></tr></tbody></table></div>}
}
}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0;border:1px solid #dce4ef;padding:16px;border-radius:12px}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;text-align:left;white-space:nowrap}input{width:160px;padding:8px;border:1px solid #abb8cc;border-radius:5px}button{margin-top:12px;padding:10px;background:#4f46e5;color:white;border:0;border-radius:6px;cursor:pointer}button:disabled{opacity:.6}@media(max-width:600px){.allocations thead{display:none}.allocations,.allocations tbody,.allocations tr,.allocations td,.allocations th{display:block;width:100%;box-sizing:border-box}.allocations tr{margin:12px 0;border:1px solid #dce4ef;border-radius:8px}.allocations td{display:flex;justify-content:space-between;align-items:center;gap:8px;white-space:normal}.allocations td::before{content:attr(data-label);font-weight:600}.allocations input{width:120px;min-width:0}}`]})
export class FrozenCustomScenarioComponent{
  private readonly i18n=inject(I18nService);

 readonly stored=input<any>(null);readonly allocation=signal<Record<string,string>>({});readonly result=signal<any>(null);readonly error=signal('');readonly busy=signal(false);private readonly http=inject(HttpClient);private generation=0;
 constructor(){effect(()=>{const s=this.stored();++this.generation;this.result.set(null);this.error.set('');this.busy.set(false);this.allocation.set(Object.fromEntries((s?.evidence?.problem?.variables || []).map((v:any)=>[v.id,String(s.evidence.scenarios?.current?.allocation?.[v.id] ?? v.current_spend ?? '')])));});}
 eligible():boolean{const s=this.stored();return !!s?.id&&s?.evidence?.status==='checked_reference_scenario'&&s?.evidence?.scenarios?.optimized?.check?.status==='checked'&&Array.isArray(s?.evidence?.problem?.variables);}
 edit(id:string,value:string):void{++this.generation;this.busy.set(false);this.result.set(null);this.error.set('');this.allocation.update(a=>({...a,[id]:value}));}
 evaluate():void{if(!this.eligible())return;const s=this.stored(),generation=++this.generation,snapshot=s.evidence.snapshot_id;this.result.set(null);this.error.set('');if(Object.values(this.allocation()).some(v=>! /^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(v))){this.error.set(this.i18n.t('lab.use_plain_nonnegative_decimal_strings_for_every'));return;}this.busy.set(true);this.http.post<any>(`/api/v1/analytics/decision-evidence/${s.id}/custom-scenario`,{allocation:{...this.allocation()}}).subscribe({next:r=>{if(generation!==this.generation||this.stored()?.id!==s.id||this.stored()?.evidence?.snapshot_id!==snapshot)return;this.busy.set(false);if(r.data?.snapshot_id!==snapshot||r.data?.parent_audit_hash!==s.evidence.audit_hash){this.error.set(this.i18n.t('lab.custom_result_identity_mismatch_no_result_is_dis'));return;}this.result.set(r.data);},error:()=>{if(generation===this.generation){this.busy.set(false);this.error.set(this.i18n.t('lab.custom_evaluation_unavailable_invalid_allocation'));}}});}
}
