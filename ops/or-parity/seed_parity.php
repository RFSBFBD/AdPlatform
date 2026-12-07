<?php
use App\Models\{User,ConnectedAdAccount,Campaign,PerformanceMetric};
use Illuminate\Support\Facades\DB;
chdir('/tmp/AdPlatform/backend');
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (!str_ends_with(DB::connection()->getDatabaseName(), '_e2e')) { fwrite(STDERR,"refusing: not _e2e\n"); exit(2); }
$ids = DB::table('users')->where('email','parity@e2e.invalid')->pluck('id');
if ($ids->isNotEmpty()) {
  $acc = DB::table('connected_ad_accounts')->whereIn('user_id',$ids)->pluck('id');
  DB::table('performance_metrics')->whereIn('connected_ad_account_id',$acc)->delete();
  DB::table('campaigns')->whereIn('connected_ad_account_id',$acc)->delete();
  DB::table('connected_ad_accounts')->whereIn('id',$acc)->delete();
  DB::table('users')->whereIn('id',$ids)->delete();
}
$u = User::factory()->create(['name'=>'Parity Owner','email'=>'parity@e2e.invalid']); $u->assignRole('Owner');
$md = ['outcome_contract'=>['version'=>'source-outcomes-1','provider'=>'meta','count_metric'=>'synthetic-purchase','value_metric'=>'synthetic-purchase-value','attribution_basis'=>'synthetic-only','value_truth'=>'provider_reported_not_verified_sales','cross_source_equivalence'=>false],'normalization_version'=>'strict-operands-1','account_metadata_source'=>'provider-discovery-explicit-1','metric_definition'=>['version'=>'meta-pixel-purchase-1','normalization'=>'strict-meta-operands-1','account_metadata_source'=>'meta-discovery-explicit-1','conversion'=>'offsite_conversion.fb_pixel_purchase','value'=>'offsite_conversion.fb_pixel_purchase']];
$make = function (string $name, int $seed, float $base) use ($u, $md) {
  $a = ConnectedAdAccount::create(['user_id'=>$u->id,'provider'=>'meta','external_account_id'=>'parity-'.$seed,'account_name'=>$name,'currency'=>'USD','timezone'=>'UTC','access_token'=>'fixture','metadata'=>['metadata_source'=>['version'=>'provider-discovery-explicit-1','currency'=>'USD','timezone'=>'UTC']]]);
  $c = Campaign::create(['connected_ad_account_id'=>$a->id,'provider'=>'meta','external_campaign_id'=>'parity-camp-'.$seed,'name'=>$name.' campaign','currency'=>'USD']);
  $n = 45;
  for ($i=0;$i<$n;$i++) {
    $f = 1.0 + ($i*7%$n)/$n*3.0;
    $imp = 10000 + ($i*37%11)*100;
    $ctr = ($f<2.5 ? 0.02 : 0.02-0.008*($f-2.5)) + ((($i*13%7)-3)*0.0001);
    $clicks = max(1,(int)round($imp*$ctr));
    PerformanceMetric::create(['metadata'=>$md,'connected_ad_account_id'=>$a->id,'campaign_id'=>$c->id,'provider'=>'meta','currency'=>'USD','date'=>now()->subDays($n-$i)->toDateString(),'frequency'=>$f,'impressions'=>$imp,'clicks'=>$clicks,'spend'=>$base+$i,'conversions'=>5+$i%3,'conversion_value'=>($base+$i)*(2.5+($i%5)*0.1),'reach'=>5000]);
  }
  return $a;
};
$make('Parity Meta A', 1, 100.0);
$make('Parity Meta B', 2, 140.0);
$g = ConnectedAdAccount::create(['user_id'=>$u->id,'provider'=>'google','external_account_id'=>'parity-google','account_name'=>'Parity Google','currency'=>'USD','timezone'=>'UTC','access_token'=>'fixture','metadata'=>['metadata_source'=>['version'=>'provider-discovery-explicit-1','currency'=>'USD','timezone'=>'UTC']]]);
$gc = Campaign::create(['connected_ad_account_id'=>$g->id,'provider'=>'google','external_campaign_id'=>'parity-google-camp','name'=>'Parity Google campaign','currency'=>'USD']);
for ($i=0;$i<45;$i++) {
  $f = 1.0 + ($i*5%45)/45*3.0;
  $imp = 9000 + ($i*29%13)*120;
  $ctr = ($f<2.2 ? 0.019 : 0.019-0.006*($f-2.2)) + ((($i*11%5)-2)*0.0001);
  $clicks = max(1,(int)round($imp*$ctr));
  $spend = 80.0 + $i*1.5;
  PerformanceMetric::create(['metadata'=>$md+['outcome_contract'=>array_merge($md['outcome_contract'],['provider'=>'google'])],'connected_ad_account_id'=>$g->id,'campaign_id'=>$gc->id,'provider'=>'google','currency'=>'USD','date'=>now()->subDays(45-$i)->toDateString(),'frequency'=>$f,'impressions'=>$imp,'clicks'=>$clicks,'spend'=>$spend,'conversions'=>4+$i%4,'conversion_value'=>$spend*(2.2+($i%4)*0.12),'reach'=>4200]);
}

echo json_encode(['user_id'=>$u->id,'email'=>'parity@e2e.invalid']), "\n";
