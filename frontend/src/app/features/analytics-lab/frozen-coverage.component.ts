import {Component,input,inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TPipe} from '../../core/i18n/t.pipe';
import {I18nService} from '../../core/i18n/i18n.service';
@Component({selector:'app-frozen-coverage',standalone:true,imports:[CommonModule,TPipe],template:`<section><h4>{{ 'lab.supplied_calendar_and_missing_operands' | t }}</h4>
@if(coverage()?.snapshot_id===snapshot() && coverage()?.status==='audited_supplied_calendar_only'){
<p>{{coverage().window}} ({{coverage().timezone}}). {{coverage().returned_cells}} {{ 'lab.returned_entity_days_of' | t }} {{coverage().expected_cells_within_supplied_entities}} {{ 'lab.expected_cells_within_supplied_entities_missing' | t }} {{coverage().missing_cells_within_supplied_entities}}{{ 'lab.supplied_grid_complete' | t }} {{coverage().supplied_grid_complete}}{{ 'lab.provider_inventory_completeness_unknown_not_infe' | t }}</p>
<p>{{coverage().limits}}</p><details><summary>{{ 'lab.entity_day_gaps_and_unknown_metric_operands' | t }}</summary><p>{{ 'lab.missing_metric_counts_below_apply_only_to_return' | t }}</p>
<div class="scroll"><table><thead><tr><th>{{ 'lab.entity' | t }}</th><th>{{ 'lab.returned_declared_days' | t }}</th><th>{{ 'lab.missing_days' | t }}</th><th>{{ 'lab.missing_metric_operands_in_returned_rows' | t }}</th></tr></thead><tbody>@for(entry of coverage().entities | keyvalue;track entry.key){<tr><td>{{entry.key}}</td><td>{{row(entry.value).returned_days}} / {{row(entry.value).declared_window_days}}</td><td>{{row(entry.value).missing_entity_days}}: {{row(entry.value).missing_day_examples.join(', ') || 'none'}}@if(row(entry.value).missing_day_examples_truncated){ (examples only)}</td><td>{{row(entry.value).missing_operands_within_returned_rows | json}}</td></tr>}</tbody></table></div></details>
}@else{<p>{{ 'lab.unavailable_281211' | t }} {{coverage()?.reason || 'same-snapshot supplied-calendar audit required'}}{{ 'lab.no_omitted_contribution_assumed_zero' | t }}</p>}
</section>`,styles:[`:host{display:block;min-width:0}section{margin:18px 0}p{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.scroll{overflow:auto}table{border-collapse:collapse;font-size:12px;width:100%}td,th{padding:9px;border-bottom:1px solid #dce4ef;white-space:nowrap;text-align:left}summary{cursor:pointer}`]})
export class FrozenCoverageComponent{
  private readonly i18n=inject(I18nService);

 readonly coverage=input<any>(null);readonly snapshot=input('');row(value:any):any{return value;}
}
