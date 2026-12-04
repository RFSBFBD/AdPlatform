<?php

namespace App\Services\Alerts;

use App\Models\Alert;
use App\Models\AlertRule;
use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Models\Scopes\ClientWorkspaceScope;
use Illuminate\Support\Carbon;

/**
 * Month-to-date recorded spend of one client against its monthly cap. Only rows in the rule's own currency are
 * counted: other currencies are never converted or guessed, they are reported as "not compared".
 * An alert is raised once per rule, kind and month (unique key), so running this again never duplicates it.
 */
class BudgetAlertService
{
    /** @return array{spend: float, other_currencies: string[]} */
    public function monthToDate(AlertRule $rule, ?Carbon $now = null): array
    {
        $now ??= now();
        $ids = ConnectedAdAccount::withoutGlobalScope(ClientWorkspaceScope::class)->where('client_id', $rule->client_id)->pluck('id');
        $rows = PerformanceMetric::whereIn('connected_ad_account_id', $ids)
            ->whereDate('date', '>=', $now->copy()->startOfMonth()->toDateString())
            ->whereDate('date', '<=', $now->toDateString())
            ->whereNotNull('spend')->get(['spend', 'currency']);
        $same = $rows->filter(fn ($r) => strtoupper((string) $r->currency) === strtoupper($rule->currency));
        $other = $rows->reject(fn ($r) => strtoupper((string) $r->currency) === strtoupper($rule->currency))->pluck('currency')->unique()->values()->all();

        return ['spend' => round((float) $same->sum('spend'), 2), 'other_currencies' => $other];
    }

    /** @return Alert[] newly created alerts */
    public function evaluate(?int $tenantId = null, ?Carbon $now = null): array
    {
        $now ??= now();
        $period = $now->format('Y-m');
        $q = AlertRule::where('active', true);
        if ($tenantId !== null) {
            $q->whereIn('client_id', \App\Models\Client::where('user_id', $tenantId)->select('id'));
        }
        $created = [];
        foreach ($q->get() as $rule) {
            $spend = $this->monthToDate($rule, $now)['spend'];
            foreach ([['cap', 100], ['warn', $rule->warn_percent]] as [$kind, $pct]) {
                if ($rule->monthly_cap > 0 && $spend >= $rule->monthly_cap * $pct / 100) {
                    $a = Alert::firstOrCreate(
                        ['alert_rule_id' => $rule->id, 'kind' => $kind, 'period' => $period],
                        ['client_id' => $rule->client_id, 'spend' => $spend, 'cap' => $rule->monthly_cap, 'currency' => $rule->currency, 'created_at' => $now],
                    );
                    if ($a->wasRecentlyCreated) {
                        $created[] = $a;
                    }
                }
            }
        }

        return $created;
    }
}
