import {Component,inject,signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-platform-comparison',standalone:true,imports:[CommonModule,FormsModule,TPipe],template:`
<section><h3>{{ 'lab.platform_comparability_view' | t }}</h3>
<p>{{ 'lab.shows_each_owned_account_s_recorded_totals_next' | t }}</p>
<div class="controls"><div><label for="pc-ids">{{ 'lab.owned_account_ids_comma_separated' | t }}</label><input id="pc-ids" [ngModel]="ids()" (ngModelChange)="ids.set($event);clear()" placeholder="1,2"/></div><button (click)="load()" [disabled]="loading()">{{loading()?('lab.loading' | t):('lab.show_gates' | t)}}</button></div>
@if(result();as r){@if(r.reason){<p role="alert">{{r.reason}}</p>}
@if(r.platforms?.length){<div class="table-wrap"><table><thead><tr><th>{{ 'lab.account' | t }}</th><th>{{ 'lab.provider' | t }}</th><th>{{ 'lab.window' | t }}</th><th>{{ 'lab.spend_account_currency' | t }}</th><th>{{ 'lab.reported_conversions' | t }}</th><th>{{ 'lab.own_definition' | t }}</th></tr></thead><tbody>@for(p of r.platforms;track p.account_id){<tr><td>{{p.account_id}}</td><td>{{p.provider}}</td><td>{{p.window.start}} to {{p.window.end}} ({{p.window.timezone}})</td><td>{{p.spend}} {{p.currency}}</td><td>{{p.conversions}}</td><td>{{p.definition.conversion||'Unknown'}} / {{p.definition.attribution||'Unknown'}}</td></tr>}</tbody></table></div>}
@for(x of r.excluded||[];track $index){<p>{{ 'lab.account' | t }} {{x.account_id}} ({{x.provider}}{{ 'lab.excluded' | t }} {{x.reason}}</p>}
@for(pr of r.pairs||[];track $index){<div class="pair"><strong>{{ 'lab.accounts' | t }} {{pr.accounts[0]}} {{ 'lab.and' | t }} {{pr.accounts[1]}}: {{pr.verdict==='not_comparable'?('lab.not_comparable_6ac3d8' | t):pr.verdict}}</strong><ul>@for(b of pr.blockers;track $index){<li>{{b}}</li>}</ul><p>{{pr.allowed_use}}</p></div>}
@if(r.note){<p>{{r.note}}</p>}}</section>`,styles:[`:host{display:block;min-width:0}section{border:1px solid var(--border-color,#dce4ef);border-radius:16px;padding:24px;background:var(--bg-surface,#fff);min-width:0}h3{font-size:19px;margin:0}p,li{font-size:12px;line-height:1.7;color:var(--text-muted,#64748b)}.controls{display:flex;gap:14px;flex-wrap:wrap;align-items:end}.controls>div{flex:1;min-width:160px}label{display:block;font-size:12px;margin-bottom:7px}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:var(--bg-surface,#fff);color:inherit}button{padding:11px 16px;background:#4f46e5;color:#fff;border:0;border-radius:8px}.table-wrap{overflow-x:auto}table{border-collapse:collapse;font-size:12px}td,th{padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:left}.pair{margin-top:12px;padding:12px;border-radius:10px;background:#f1f5f9;overflow-wrap:anywhere}`]})
export class PlatformComparisonComponent{
  private readonly i18n=inject(I18nService);

 private readonly http=inject(HttpClient);private request=0;
 readonly ids=signal('');readonly result=signal<any>(null);readonly loading=signal(false);
 clear():void{this.request++;this.result.set(null);this.loading.set(false);}
 load():void{this.clear();const parts=this.ids().split(',').map(x=>x.trim()).filter(x=>x!=='');const nums=parts.map(Number);if(!parts.length||parts.length>8||nums.some(n=>!Number.isInteger(n)||n<=0)||new Set(nums).size!==nums.length){this.result.set({status:'invalid_input',reason:this.i18n.t('lab.enter_1_to_8_distinct_owned_account_ids')});return;}const key=this.request;this.loading.set(true);this.http.get<any>('/api/v1/analytics/platform-comparison',{params:{'account_ids[]':nums.map(String),days:30}}).subscribe({next:r=>{if(key===this.request){this.result.set(r.data);this.loading.set(false);}},error:e=>{if(key===this.request){this.result.set({status:'unavailable',reason:e.status===404?this.i18n.t('lab.one_of_these_account_ids_is_not_among_your_accou'):e.status===422?this.i18n.t('lab.check_the_account_ids_and_try_again'):this.i18n.t('lab.comparison_unavailable')});this.loading.set(false);}}});}
}
