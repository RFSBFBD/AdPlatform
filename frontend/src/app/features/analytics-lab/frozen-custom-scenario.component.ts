import {Component, effect, inject, input, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-custom-scenario',standalone:true,imports:[CommonModule,FormsModule,TPipe],template:`
<section><h4>Try a custom frozen allocation</h4><p>Evaluate budget strings against this archive's original models and constraints. This does not optimize again, save a replacement archive or change any campaign. No source is fetched.</p>
@if(eligible()){
<p>Currency {{stored().evidence.problem.currency}}. Use plain nonnegative decimal strings without separators or exponents. Bounds and target constraints are checked by the server. Every edit clears the previous evaluation.</p>
<div class="scroll"><table class="allocations"><thead><tr><th>Atomic entity</th><th>Minimum</th><th>Maximum</th><th>Custom period budget</th></tr></thead><tbody>
@for(v of stored().evidence.problem.variables;track v.id){<tr><th>{{v.id}}</th><td data-label="Minimum">{{v.minimum}}</td><td data-label="Maximum">{{v.maximum}}</td><td data-label="Custom period budget"><input [attr.aria-label]="'Custom period budget for '+v.id" type="text" inputmode="decimal" [ngModel]="allocation()[v.id]" (ngModelChange)="edit(v.id,$event)" /></td></tr>}
</tbody></table></div><button (click)="evaluate()" [disabled]="busy()">{{busy()?'Evaluating frozen inputs':'Evaluate custom allocation'}}</button>
}@else{<p>Unavailable: a checked archived optimization with matching frozen evidence is required. No example allocation is substituted.</p>}
@if(error()){<p role="alert">{{error()}}</p>}
@if(result();as r){<h5>{{r.status}}</h5><p>{{r.reason || r.limits}}</p>
@if(r.custom){<p>Original archive unchanged: {{!r.stored_archive_changed}}. Operational approval: {{r.operational_approval}}. Snapshot {{r.snapshot_id}}.</p><p>Check: {{r.custom.check.status}}. Exact spend {{r.custom.check.spend_exact}} {{stored().evidence.problem.currency}}. Approximate modeled response {{r.custom.check.response_approximate ?? 'Unavailable'}} {{stored().evidence.problem.response_unit}}.</p>
@for(reason of r.custom.check.reasons || [];track reason){<p>{{reason}}</p>}
@if(r.custom.check.status==='checked'){<p>Compared with the checked optimized reference, not historical actuals. Response differences are not causal lift or probabilities.</p><div class="scroll"><table><thead><tr><th>Scenario</th><th>Exact spend</th><th>Approximate modeled response</th></tr></thead><tbody><tr><th>Custom</th><td>{{r.custom.check.spend_exact}}</td><td>{{r.custom.check.response_approximate}}</td></tr><tr><th>Frozen optimized</th><td>{{r.optimized_reference.check.spend_exact}}</td><td>{{r.optimized_reference.check.response_approximate}}</td></tr></tbody></table></div>}
}
}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0;border:1px solid #dce4ef;padding:16px;border-radius:12px}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;text-align:left;white-space:nowrap}input{width:160px;padding:8px;border:1px solid #abb8cc;border-radius:5px}button{margin-top:12px;padding:10px;background:#4f46e5;color:white;border:0;border-radius:6px;cursor:pointer}button:disabled{opacity:.6}@media(max-width:600px){.allocations thead{display:none}.allocations,.allocations tbody,.allocations tr,.allocations td,.allocations th{display:block;width:100%;box-sizing:border-box}.allocations tr{margin:12px 0;border:1px solid #dce4ef;border-radius:8px}.allocations td{display:flex;justify-content:space-between;align-items:center;gap:8px;white-space:normal}.allocations td::before{content:attr(data-label);font-weight:600}.allocations input{width:120px;min-width:0}}`]})
export class FrozenCustomScenarioComponent{
  private readonly i18n=inject(I18nService);

 readonly stored=input<any>(null);readonly allocation=signal<Record<string,string>>({});readonly result=signal<any>(null);readonly error=signal('');readonly busy=signal(false);private readonly http=inject(HttpClient);private generation=0;
 constructor(){effect(()=>{const s=this.stored();++this.generation;this.result.set(null);this.error.set('');this.busy.set(false);this.allocation.set(Object.fromEntries((s?.evidence?.problem?.variables || []).map((v:any)=>[v.id,String(s.evidence.scenarios?.current?.allocation?.[v.id] ?? v.current_spend ?? '')])));});}
 eligible():boolean{const s=this.stored();return !!s?.id&&s?.evidence?.status==='checked_reference_scenario'&&s?.evidence?.scenarios?.optimized?.check?.status==='checked'&&Array.isArray(s?.evidence?.problem?.variables);}
 edit(id:string,value:string):void{++this.generation;this.busy.set(false);this.result.set(null);this.error.set('');this.allocation.update(a=>({...a,[id]:value}));}
 evaluate():void{if(!this.eligible())return;const s=this.stored(),generation=++this.generation,snapshot=s.evidence.snapshot_id;this.result.set(null);this.error.set('');if(Object.values(this.allocation()).some(v=>! /^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(v))){this.error.set('Use plain nonnegative decimal strings for every budget. Nothing was evaluated.');return;}this.busy.set(true);this.http.post<any>(`/api/v1/analytics/decision-evidence/${s.id}/custom-scenario`,{allocation:{...this.allocation()}}).subscribe({next:r=>{if(generation!==this.generation||this.stored()?.id!==s.id||this.stored()?.evidence?.snapshot_id!==snapshot)return;this.busy.set(false);if(r.data?.snapshot_id!==snapshot||r.data?.parent_audit_hash!==s.evidence.audit_hash){this.error.set('Custom result identity mismatch. No result is displayed.');return;}this.result.set(r.data);},error:()=>{if(generation===this.generation){this.busy.set(false);this.error.set('Custom evaluation unavailable, invalid allocation or integrity check failed. Archive unchanged.');}}});}
}
