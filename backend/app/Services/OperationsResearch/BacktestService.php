<?php

namespace App\Services\OperationsResearch;

use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Services\Analytics\ResponseCurveFitter;
use App\Services\OperationsResearch\Strategies\GenericCurveOptimizer;
use Illuminate\Support\Facades\DB;

/**
 * Model-based backtest: fit each channel's response curve on the FIT window only,
 * then measure on the unseen EVALUATION window (a) what the curve predicted for the
 * actual spend vs what was actually reported, and (b) what the optimizer would have
 * allocated for the same total budget. Every number is a model estimate against
 * reported history; without a real holdout experiment this is not causal proof.
 */
final class BacktestService
{
    public function __construct(private ResponseCurveFitter $fitter) {}

    public function run(int $userId, array $options): array
    {
        $evalDays = (int) ($options['evaluation_days'] ?? 7);
        if ($evalDays < 3 || $evalDays > 14) {
            return $this->abstain('invalid_constraints', 'evaluation_days must be between 3 and 14.');
        }
        $windowDays = AdvertisingOptimizationService::WINDOW_DAYS;
        $fitDays = $windowDays - $evalDays;

        $accounts = ConnectedAdAccount::where('user_id', $userId)->get(['id', 'provider']);
        if ($accounts->isEmpty()) {
            return $this->abstain('no_accounts', 'No connected ad accounts.');
        }

        $end = now()->subDay()->toDateString();
        $start = now()->subDays($windowDays)->toDateString();
        $fitEnd = now()->subDays($evalDays + 1)->toDateString();

        $rows = PerformanceMetric::whereIn('connected_ad_account_id', $accounts->pluck('id'))
            ->whereDate('date', '>=', $start)->whereDate('date', '<=', $end)
            ->select('provider', 'date', DB::raw('SUM(spend) as spend'), DB::raw('SUM(conversion_value) as revenue'))
            ->groupBy('provider', 'date')->orderBy('date')->get();

        $channels = [];
        $excluded = [];
        foreach ($rows->groupBy('provider') as $provider => $pr) {
            $fitPts = [];
            $evalSpend = 0.0;
            $evalRevenue = 0.0;
            foreach ($pr as $r) {
                $d = substr((string) $r->date, 0, 10);
                if ($d <= $fitEnd) {
                    $fitPts[] = ['spend' => (float) $r->spend, 'response' => (float) $r->revenue];
                } else {
                    $evalSpend += (float) $r->spend;
                    $evalRevenue += (float) $r->revenue;
                }
            }
            if ($evalSpend <= 0) {
                $excluded[] = "$provider excluded: no spend in the evaluation window.";
                continue;
            }
            $fit = $this->fitter->fit($fitPts);
            if (($fit['status'] ?? null) !== 'ok') {
                $excluded[] = "$provider excluded: " . (string) ($fit['reason'] ?? 'curve fit failed');
                continue;
            }
            $channels[] = [
                'channel' => (string) $provider,
                'curve' => $fit['curve']->overDays($evalDays),
                'eval_spend' => $evalSpend,
                'eval_revenue' => $evalRevenue,
                'model' => $fit['model'] ?? null,
                'fit_validation' => $fit['validation'] ?? null,
            ];
        }
        if ($channels === []) {
            return $this->abstain('insufficient_data', 'No channel had both a fittable curve and evaluation-window spend.', $excluded);
        }

        $budget = array_sum(array_map(fn ($c) => $c['eval_spend'], $channels));
        $optChannels = array_map(fn ($c) => [
            'channel' => $c['channel'], 'display_name' => $c['channel'], 'curve' => $c['curve'],
            'current_spend' => $c['eval_spend'], 'current_revenue' => $c['eval_revenue'], 'min' => 0.0, 'max' => $budget,
        ], $channels);
        $opt = (new GenericCurveOptimizer())->optimize($budget, $optChannels, ['budget_mode' => 'exact']);
        if ($opt->status !== 'ok') {
            return $this->abstain((string) $opt->status, (string) ($opt->statusMessage ?? 'Optimizer produced no scenario on the backtest budget.'), $excluded);
        }
        $optimal = [];
        foreach ($opt->channelAllocations as $a) {
            $optimal[$a['channel']] = (float) $a['optimal_spend'];
        }

        $rowsOut = [];
        $modeledAtActualTotal = 0.0;
        $modeledAtOptimalTotal = 0.0;
        $actualTotal = 0.0;
        foreach ($channels as $c) {
            $modeledAtActual = $c['curve']->revenueAt($c['eval_spend']);
            $optSpend = $optimal[$c['channel']] ?? 0.0;
            $modeledAtOptimal = $c['curve']->revenueAt($optSpend);
            $modeledAtActualTotal += $modeledAtActual;
            $modeledAtOptimalTotal += $modeledAtOptimal;
            $actualTotal += $c['eval_revenue'];
            $rowsOut[] = [
                'channel' => $c['channel'],
                'model' => $c['model'],
                'eval_spend' => round($c['eval_spend'], 2),
                'actual_revenue' => round($c['eval_revenue'], 2),
                'modeled_revenue_at_actual_spend' => round($modeledAtActual, 2),
                'prediction_error_rel' => $c['eval_revenue'] > 0 ? round(($modeledAtActual - $c['eval_revenue']) / $c['eval_revenue'], 4) : null,
                'optimal_spend' => round($optSpend, 2),
                'modeled_revenue_at_optimal_spend' => round($modeledAtOptimal, 2),
                'fit_validation' => $c['fit_validation'],
            ];
        }

        return [
            'status' => 'ok',
            'window' => ['start' => $start, 'end' => $end],
            'fit_days' => $fitDays,
            'evaluation_days' => $evalDays,
            'channels' => $rowsOut,
            'excluded' => $excluded,
            'portfolio' => [
                'eval_spend' => round($budget, 2),
                'actual_revenue' => round($actualTotal, 2),
                'modeled_revenue_at_actual_spend' => round($modeledAtActualTotal, 2),
                'modeled_revenue_at_optimal_spend' => round($modeledAtOptimalTotal, 2),
                'opportunity_gain_rel' => $modeledAtActualTotal > 0 ? round(($modeledAtOptimalTotal - $modeledAtActualTotal) / $modeledAtActualTotal, 4) : null,
                'prediction_error_rel' => $actualTotal > 0 ? round(($modeledAtActualTotal - $actualTotal) / $actualTotal, 4) : null,
            ],
            'caveats' => [
                'Model-based replay, not causal proof: curves are fitted on reported history and the uplift is measured inside the same model.',
                'prediction_error_rel compares the curve (fitted WITHOUT the evaluation days) against what platforms later reported; it measures generalization, not attribution quality.',
                'Missing days inside the window are not zero-filled; platform-reported figures can still restate.',
            ],
        ];
    }

    private function abstain(string $status, string $reason, array $excluded = []): array
    {
        return ['status' => $status, 'reason' => $reason, 'excluded' => $excluded, 'channels' => [], 'caveats' => []];
    }
}
