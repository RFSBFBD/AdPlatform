<?php
namespace App\Services\OperationsResearch;
/** Validate a runtime claim independently from the choice feasibility checks. Not an external proof. */
final class DiscreteSolverCertificate
{
 public function accepts(array $r,float $spend,float $response,bool $minimumSpendObjective):bool{
  if(($r['solver']??null)!=='scipy.optimize.milp/HiGHS'||($r['model_version']??null)!=='discrete-menu-4'||!is_string($r['scipy_version']??null)||!preg_match('/^[0-9]+\.[0-9]+\.[0-9]+(?:[a-zA-Z0-9.+-]*)$/',$r['scipy_version'])||($r['solver_status']??null)!==0)return false;
  foreach(['mip_gap','objective_response']as$key)if(!isset($r[$key])||!is_int($r[$key])&&!is_float($r[$key])||!is_finite((float)$r[$key]))return false;
  if($r['mip_gap']<0||$r['mip_gap']>1e-8||abs($response-$r['objective_response'])>1e-5*max(1,$response))return false;
  $lam=$r['spend_penalty_lambda']??null;
  if($lam!==null){
   if(!is_numeric($lam)||$lam<0||!is_finite((float)$lam))return false;
   foreach(['objective_spend','objective_value','dual_value_bound'] as $k2)if(!isset($r[$k2])||!is_numeric($r[$k2])||!is_finite((float)$r[$k2]))return false;
   if(abs($spend-$r['objective_spend'])>1e-6||abs($response-$lam*$spend-$r['objective_value'])>1e-5*max(1,abs($response-$lam*$spend)))return false;
   if(abs(($response-$lam*$spend)-$r['dual_value_bound'])>1e-5*max(1,abs($response-$lam*$spend)))return false;
   return true;
  }
  $key=$minimumSpendObjective?'dual_spend_bound':'dual_response_bound';if(!isset($r[$key])||!is_int($r[$key])&&!is_float($r[$key])||!is_finite((float)$r[$key]))return false;
  $objective=$minimumSpendObjective?$spend:$response;$tolerance=1e-5*max(1,$objective);if(abs($objective-$r[$key])>$tolerance)return false;
  if($minimumSpendObjective&&(!isset($r['objective_spend'])||!is_numeric($r['objective_spend'])||!is_finite((float)$r['objective_spend'])||abs($spend-$r['objective_spend'])>1e-6))return false;
  return true;
 }
}
