import {Component,inject,signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-platform-comparison',standalone:true,imports:[CommonModule,FormsModule,TPipe],template:`
<section><h3>Platform comparability view</h3>
<p>Shows each owned account's recorded totals next to the gates that decide whether two platforms can be compared: attribution, conversion definition, currency, data window, sample size, objective, audience and funnel position. It never ranks platforms or adds their conversions together.</p>
<div class="controls"><div><label for="pc-ids">Owned account IDs (comma separated)</label><input id="pc-ids" [ngModel]="ids()" (ngModelChange)="ids.set($event);clear()" placeholder="1,2"/></div><button (click)="load()" [disabled]="loading()">{{loading()?'Loading...':'Show gates'}}</button></div>
@if(result();as r){@if(r.reason){<p role="alert">{{r.reason}}</p>}
@if(r.platforms?.length){<div class="table-wrap"><table><thead><tr><th>Account</th><th>Provider</th><th>Window</th><th>Spend (account currency)</th><th>Reported conversions</th><th>Own definition</th></tr></thead><tbody>@for(p of r.platforms;track p.account_id){<tr><td>{{p.account_id}}</td><td>{{p.provider}}</td><td>{{p.window.start}} to {{p.window.end}} ({{p.window.timezone}})</td><td>{{p.spend}} {{p.currency}}</td><td>{{p.conversions}}</td><td>{{p.definition.conversion||'Unknown'}} / {{p.definition.attribution||'Unknown'}}</td></tr>}</tbody></table></div>}
@for(x of r.excluded||[];track $index){<p>Account {{x.account_id}} ({{x.provider}}) excluded: {{x.reason}}</p>}
@for(pr of r.pairs||[];track $index){<div class="pair"><strong>Accounts {{pr.accounts[0]}} and {{pr.accounts[1]}}: {{pr.verdict==='not_comparable'?'Not comparable':pr.verdict}}</strong><ul>@for(b of pr.blockers;track $index){<li>{{b}}</li>}</ul><p>{{pr.allowed_use}}</p></div>}
@if(r.note){<p>{{r.note}}</p>}}</section>`,styles:[`:host{display:block;min-width:0}section{border:1px solid var(--border-color,#dce4ef);border-radius:16px;padding:24px;background:var(--bg-surface,#fff);min-width:0}h3{font-size:19px;margin:0}p,li{font-size:12px;line-height:1.7;color:var(--text-muted,#64748b)}.controls{display:flex;gap:14px;flex-wrap:wrap;align-items:end}.controls>div{flex:1;min-width:160px}label{display:block;font-size:12px;margin-bottom:7px}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:var(--bg-surface,#fff);color:inherit}button{padding:11px 16px;background:#4f46e5;color:#fff;border:0;border-radius:8px}.table-wrap{overflow-x:auto}table{border-collapse:collapse;font-size:12px}td,th{padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:left}.pair{margin-top:12px;padding:12px;border-radius:10px;background:#f1f5f9;overflow-wrap:anywhere}`]})
export class PlatformComparisonComponent{
  private readonly i18n=inject(I18nService);

 private readonly http=inject(HttpClient);private request=0;
 readonly ids=signal('');readonly result=signal<any>(null);readonly loading=signal(false);
 clear():void{this.request++;this.result.set(null);this.loading.set(false);}
 load():void{this.clear();const parts=this.ids().split(',').map(x=>x.trim()).filter(x=>x!=='');const nums=parts.map(Number);if(!parts.length||parts.length>8||nums.some(n=>!Number.isInteger(n)||n<=0)||new Set(nums).size!==nums.length){this.result.set({status:'invalid_input',reason:'Enter 1 to 8 distinct owned account IDs.'});return;}const key=this.request;this.loading.set(true);this.http.get<any>('/api/v1/analytics/platform-comparison',{params:{'account_ids[]':nums.map(String),days:30}}).subscribe({next:r=>{if(key===this.request){this.result.set(r.data);this.loading.set(false);}},error:e=>{if(key===this.request){this.result.set({status:'unavailable',reason:e.status===404?'One of these account IDs is not among your accounts.':e.status===422?'Check the account IDs and try again.':'Comparison unavailable.'});this.loading.set(false);}}});}
}
