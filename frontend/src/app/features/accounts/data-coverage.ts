import './accounts-dict';
import { I18nService, tr, lazyLabels } from '../../core/i18n/i18n.service';
export interface SyncProvenance { stored_rows:number; row_provenance:string; last_attempt_status:string|null; last_successful_sync_at:string|null; legacy_sync_timestamp:string|null; success_basis:string; }
export function provenanceLine(p:SyncProvenance):string {
 const d=(v:string)=>new Date(v).toISOString().slice(0,16).replace('T',' ')+' UTC';
 const success=p.last_successful_sync_at?tr('accounts.last_successful_sync')+d(p.last_successful_sync_at):tr('accounts.no_completed_sync_audit');
 const attempt=p.last_attempt_status && p.last_attempt_status!=='completed'?tr('accounts.latest_attempt')+p.last_attempt_status:'';
 const rows=p.stored_rows>0?'; '+(p.row_provenance==='provider_lineage_recorded'?tr('accounts.stored_rows_have_provider_lineage'):p.row_provenance==='unverified_import_or_seed'?tr('accounts.stored_rows_have_no_provider'):tr('accounts.stored_rows_have_mixed_or')):'';
 const legacy=!p.last_successful_sync_at&&p.legacy_sync_timestamp?tr('accounts.legacy_timestamp')+d(p.legacy_sync_timestamp)+tr('accounts.is_not_a_completed_audit'):'';
 return success+attempt+rows+legacy;
}
export interface CoverageAccount {
  sync_provenance?:SyncProvenance; id: number; name: string | null; currency: string | null; timezone: string | null;
  last_synced_at: string | null; last_sync_status: string | null; last_sync_error: string | null; days_with_data: number;
}
export interface CoverageTotals { spend: number | null; conversion_value: number | null; impressions: number | null; clicks: number | null; conversions: number | null; }
export interface CoveragePlatform {
  provider: 'meta' | 'google' | 'tiktok' | 'snapchat' | 'taboola' | 'pinterest' | 'reddit' | 'spotify' | 'linkedin' | 'microsoft' | 'amazon' | 'x' | 'apple' | 'outbrain' | 'walmart';
  status: 'not_connected' | 'connected_no_data' | 'data_available';
  accounts: CoverageAccount[];
  days_with_data: number; first_date: string | null; last_date: string | null;
  totals_by_currency: Record<string, CoverageTotals>;
  recorded_arithmetic_by_currency?: Record<string, {metrics:Record<string,{decimal:string|null}>,arithmetic:string,source_precision:string,population?:string,finality?:string}>;
  has_conversion_value: boolean; has_campaign_level_rows: boolean; gaps: string[];
}
export interface CoverageResponse { start_date: string; end_date: string; platforms: CoveragePlatform[]; note: string; }

export const PROVIDER_LABEL: Record<CoveragePlatform['provider'], string> = {
  meta: 'Meta Ads', google: 'Google Ads', tiktok: 'TikTok Ads', snapchat: 'Snapchat Ads',
  taboola:'Taboola Ads',pinterest:'Pinterest Ads',reddit:'Reddit Ads',spotify:'Spotify Ads',linkedin:'LinkedIn Ads',microsoft:'Microsoft Advertising',amazon:'Amazon Ads',x:'X Ads',apple:'Apple Search Ads',outbrain:'Outbrain',walmart:'Walmart Connect',
};

export const STATUS_LABEL: Record<CoveragePlatform['status'], string> = lazyLabels({
  not_connected: 'accounts.not_connected',
  connected_no_data: 'accounts.connected_no_data_pulled',
  data_available: 'accounts.stored_report_rows',
});

/** Money is shown per currency and never summed across currencies. */
export function formatTotals(t: Record<string, CoverageTotals>): { currency: string; spend: string; value: string }[] {
  return Object.keys(t).sort().map((c) => ({
    currency: c,
    spend: t[c].spend == null ? tr('accounts.unknown') : t[c].spend.toFixed(2),
    value: t[c].conversion_value == null ? tr('accounts.unknown') : t[c].conversion_value.toFixed(2),
  }));
}

/** Last sync line: states what is known, never invents a time. */
export function syncLine(a: CoverageAccount): string {
  if(a.sync_provenance)return provenanceLine(a.sync_provenance);
  if (a.last_sync_status === 'failed') return tr('accounts.last_sync_failed',{err:a.last_sync_error ? ': ' + a.last_sync_error : ''});
  if (!a.last_synced_at) return tr('accounts.no_successful_sync_timestamp_recorded');
  return tr('accounts.last_sync_at',{at:a.last_synced_at.slice(0, 16).replace('T', ' ')});
}

/** Source-preserving display never falls back to rounded legacy coverage totals. */
export function formatRecordedTotals(p: Pick<CoveragePlatform,'recorded_arithmetic_by_currency'>): {currency:string;spend:string;value:string;note:string}[] {
  return Object.entries(p.recorded_arithmetic_by_currency??{}).sort(([a],[b])=>a.localeCompare(b)).map(([currency,r])=>({
    currency,spend:r.metrics['spend']?.decimal??tr('accounts.unknown'),value:r.metrics['conversion_value']?.decimal??tr('accounts.unknown'),
    note:r.arithmetic==='unavailable_original_source_integrity'?tr('accounts.current_original_source_is_unavailable'):r.arithmetic==='exact_over_original_reported_delivery_operands'?tr('accounts.original_delivery_tokens_returned_campaign'):tr('accounts.exact_stored_operands_original_source')
  }));
}

/** Arabic count words: 1 and 2 have their own forms, 3 to 10 take the plural, larger numbers stay singular. */
function arUnit(n:number,one:string,two:string,few:string):string {
 if(I18nService.instance?.lang()==='en')return n+' '+(n===1?enOne[one]:enMany[one]);
 if(n===1)return one;
 if(n===2)return two;
 return n<=10?n+' '+few:n+' '+one;
}

const enOne:Record<string,string>={'دقيقة':'minute','ساعة':'hour'};
const enMany:Record<string,string>={'دقيقة':'minutes','ساعة':'hours'};

export function elapsedSince(iso:string,now:number):string {
 const t=Date.parse(iso);
 if(!Number.isFinite(t))return tr('accounts.unknown');
 const sec=Math.floor((now-t)/1000);
 if(sec<0)return tr('accounts.timestamp_is_in_the_future');
 if(sec<60)return tr('accounts.less_than_1_minute');
 const min=Math.floor(sec/60);
 if(min<60)return arUnit(min,'دقيقة','دقيقتان','دقائق');
 const h=Math.floor(min/60);
 if(h<48)return arUnit(h,'ساعة','ساعتان','ساعات');
 const d=Math.floor(h/24);
 return d+tr('accounts.days');
}
export interface FreshnessRow { provider:string; label:string; account:string; state:'synced'|'no_completed_audit'; text:string; note:string; }
/** Spec section 65: last successful sync per connected account. No delay threshold is invented: age is shown, not judged. */
export function freshnessRows(c:CoverageResponse|null|undefined,now:number):FreshnessRow[] {
 const out:FreshnessRow[]=[];
 for(const p of c?.platforms??[]){
  if(p.status==='not_connected')continue;
  for(const a of p.accounts??[]){
   const at=a.sync_provenance?.last_successful_sync_at??null;
   const label=PROVIDER_LABEL[p.provider]??p.provider;
   const name=a.name||(tr('accounts.account_2')+a.id);
   if(at){out.push({provider:p.provider,label,account:name,state:'synced',text:tr('accounts.last_successful_sync_ago',{ago:elapsedSince(at,now)}),note:tr('accounts.provider_side_reporting_may_lag')});}
   else{out.push({provider:p.provider,label,account:name,state:'no_completed_audit',text:tr('accounts.no_completed_sync_recorded'),note:tr('accounts.stored_rows_if_any_are')});}
  }
 }
 return out;
}
