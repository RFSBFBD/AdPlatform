import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-funnel',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.explicit_linked_event_funnel' | t }}</h4>
@if(funnel()?.snapshot_id===snapshot() && funnel()?.stages && funnel()?.status!=='unavailable'){
<p>{{funnel().status}}{{ 'lab.source_events_not_unique_people_supplied_populat' | t }} {{funnel().scope.population}}{{ 'lab.window_fb762d' | t }} {{funnel().scope.reporting_window}}{{ 'lab.this_is_not_a_provider_inventory_or_a_causal_bot' | t }}</p>
<ol>@for(stage of stages;track stage){<li><strong>{{stage}}</strong><span>{{funnel().stages[stage]?.count_exact ?? ('lab.unavailable' | t)}} {{ 'lab.source_events' | t }}</span>@if(funnel().stages[stage]?.transition;as t){<p>{{t.parents_with_child_exact}} / {{t.previous_event_count_exact}} {{ 'lab.previous_stage_events_have_a_child' | t }} {{t.parents_without_child_exact}} {{ 'lab.have_no_supplied_child_parent_coverage' | t }} {{fraction(t.parent_coverage_fraction_exact)}}{{ 'lab.multiple_children_per_parent_allowed' | t }}</p>}@if(funnel().stages[stage]?.reason){<p>{{funnel().stages[stage].reason}}</p>}</li>}</ol>
<p>{{ 'lab.declared_purchase_value' | t }} {{funnel().revenue.value_exact ?? ('lab.unavailable' | t)}} {{funnel().revenue.currency}}{{ 'lab.not_verified_sales_profit_or_refund_adjusted_rev' | t }}</p>
@for(limit of funnel().limits;track limit){<p>{{limit}}</p>}
@if(attribution()?.snapshot_id===snapshot() && attribution()?.status==='computed_declared_single_click_credit'){
<details><summary>{{ 'lab.declared_single_click_purchase_credit_exact_cons' | t }}</summary><p>{{ 'lab.this_parent_chain_contains_one_selected_click_pe' | t }}</p>
@for(entry of attribution().credits | keyvalue;track entry.key){<p>{{ 'lab.click_event' | t }} {{entry.key}}{{ 'lab.purchase_event_credit' | t }} {{fraction(row(entry.value).purchase_credit_exact)}}{{ 'lab.declared_value_credit' | t }} {{fraction(row(entry.value).declared_value_credit_exact)}} {{attribution().currency}}.</p>}
<p>{{ 'lab.purchase_credit_conservation' | t }} {{attribution().credit_conservation}}{{ 'lab.value_conservation' | t }} {{attribution().value_conservation ?? ('lab.unavailable' | t)}}.</p>
@for(limit of attribution().limits;track limit){<p>{{limit}}</p>}</details>}

}@else{<p>{{ 'lab.unavailable_281211' | t }} {{funnel()?.reason || 'matching frozen linked event evidence required'}}{{ 'lab.recorded_clicks_and_a_conversion_total_do_not_es' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}ol{list-style:none;padding:0;display:grid;gap:10px}li{border:1px solid #dce4ef;border-left:4px solid #7767d5;border-radius:8px;padding:12px}strong{display:inline-block;min-width:150px}span{font-size:14px}`]})
export class FrozenFunnelComponent{
  private readonly i18n=inject(I18nService);
readonly attribution=input<any>(null);row(v:any):any{return v;}readonly funnel=input<any>(null);readonly snapshot=input('');readonly stages=['impression','click','landing','lead','qualified_lead','purchase'];fraction(v:any):string{return v?.denominator?`${v.numerator}/${v.denominator}`:this.i18n.t('lab.unavailable_zero_previous_stage_events');}}
