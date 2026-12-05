<?php

namespace App\Services\Analytics;

/**
 * Data Quality Engine (Master Spec sections 10, 65, 67).
 *
 * Produces a deterministic 0-100 score per channel from explicit checks. The
 * rubric is an engineering scoring rule (versioned, config-tunable), NOT a
 * calibrated statistical measure; the version is returned with every score so a
 * 94 today and a 94 after a rubric change are never conflated.
 *
 * Below the configured portfolio threshold the platform's answer is
 * DO NOT OPTIMIZE / INSUFFICIENT_DATA (spec section 67), not a weaker optimization.
 */
final class DataQualityEngine
{
    /**
     * Score one channel from plain facts (pure function; the caller gathers facts).
     *
     * @param array $facts {
     *   days_with_data:int, window_days:int, latest_date:?string(Y-m-d), today:string(Y-m-d),
     *   currencies:string[], has_conversion_value:bool, duplicate_rows:int,
     *   last_synced_at:?string, syncs_failed:int
     * }
     * @return array{score:float,level:string,checks:array,rubric_version:string}
     */
    public function scoreChannel(array $facts): array
    {
        $cfg = config('analytics.data_quality');
        $checks = [];
        $deduct = 0.0;

        $windowDays = max(1, (int) ($facts['window_days'] ?? 30));
        $days = max(0, (int) ($facts['days_with_data'] ?? 0));
        $missing = max(0, $windowDays - min($days, $windowDays));
        if ($missing > 0) {
            $d = min($missing * (float) $cfg['missing_day_deduction'], (float) $cfg['missing_day_deduction_cap']);
            $deduct += $d;
            $checks[] = $this->check('completeness', 'fail', $d, __('ui.dq.completeness_fail', ['days' => $days, 'window' => $windowDays, 'missing' => $missing]));
        } else {
            $checks[] = $this->check('completeness', 'pass', 0, __('ui.dq.completeness_pass', ['window' => $windowDays]));
        }

        $latest = $facts['latest_date'] ?? null;
        $today = (string) ($facts['today'] ?? date('Y-m-d'));
        $staleDays = $latest ? max(0, (int) floor((strtotime($today) - strtotime(substr((string) $latest, 0, 10))) / 86400)) : null;
        if ($latest === null) {
            $d = (float) $cfg['stale_day_deduction_cap'];
            $deduct += $d;
            $checks[] = $this->check('freshness', 'fail', $d, __('ui.dq.no_dated_rows'));
        } elseif ($staleDays > 1) {
            $d = min(($staleDays - 1) * (float) $cfg['stale_day_deduction'], (float) $cfg['stale_day_deduction_cap']);
            $deduct += $d;
            $checks[] = $this->check('freshness', 'fail', $d, __('ui.dq.freshness_fail', ['latest' => $latest, 'days' => $staleDays]));
        } else {
            $checks[] = $this->check('freshness', 'pass', 0, __('ui.dq.freshness_pass', ['latest' => $latest]));
        }

        $currencies = array_values(array_unique(array_filter((array) ($facts['currencies'] ?? []))));
        if (count($currencies) === 0) {
            $d = (float) $cfg['unknown_currency_deduction'];
            $deduct += $d;
            $checks[] = $this->check('currency', 'fail', $d, __('ui.dq.currency_unknown'));
        } elseif (count($currencies) > 1) {
            $d = (float) $cfg['mixed_currency_deduction'];
            $deduct += $d;
            $checks[] = $this->check('currency', 'fail', $d, __('ui.dq.currency_mixed', ['list' => implode(', ', $currencies)]));
        } else {
            $checks[] = $this->check('currency', 'pass', 0, __('ui.dq.currency_pass', ['currency' => $currencies[0]]));
        }

        if (!($facts['has_conversion_value'] ?? false)) {
            $d = (float) $cfg['no_conversion_value_deduction'];
            $deduct += $d;
            $checks[] = $this->check('conversion_value', 'fail', $d, __('ui.dq.no_conversion_value'));
        } else {
            $checks[] = $this->check('conversion_value', 'pass', 0, __('ui.dq.conversion_value_pass'));
        }

        $dupes = (int) ($facts['duplicate_rows'] ?? 0);
        if ($dupes > 0) {
            $d = (float) $cfg['duplicate_rows_deduction'];
            $deduct += $d;
            $checks[] = $this->check('duplicates', 'fail', $d, __('ui.dq.duplicates_fail', ['count' => $dupes]));
        } else {
            $checks[] = $this->check('duplicates', 'pass', 0, __('ui.dq.duplicates_pass'));
        }

        $failedSyncs = (int) ($facts['syncs_failed'] ?? 0);
        if ($failedSyncs > 0) {
            $checks[] = $this->check('sync_health', 'warn', 0, __('ui.dq.sync_failed', ['count' => $failedSyncs]));
        } else {
            $checks[] = $this->check('sync_health', 'pass', 0, __('ui.dq.sync_pass'));
        }

        $score = max(0.0, 100.0 - $deduct);
        return [
            'score' => round($score, 1),
            'level' => $score >= 80 ? 'high' : ($score >= (float) $cfg['optimize_threshold'] ? 'medium' : 'low'),
            'checks' => $checks,
            'rubric_version' => (string) $cfg['rubric_version'],
        ];
    }

    /**
     * Portfolio view + the spec-67 gate.
     *
     * @param array<string,array> $channelScores provider => scoreChannel() result
     * @return array{score:?float,level:string,optimize_allowed:bool,threshold:float,gate_reason:?string}
     */
    public function portfolio(array $channelScores): array
    {
        $cfg = config('analytics.data_quality');
        $threshold = (float) $cfg['optimize_threshold'];
        if ($channelScores === []) {
            return [
                'score' => null,
                'level' => 'none',
                'optimize_allowed' => false,
                'threshold' => $threshold,
                'gate_reason' => __('ui.dq.no_channel_data'),
            ];
        }
        // Portfolio score = mean of channel scores (documented aggregation; a weak
        // channel drags the average rather than hiding behind a strong one).
        $score = round(array_sum(array_map(fn($s) => (float) $s['score'], $channelScores)) / count($channelScores), 1);
        $allowed = $score >= $threshold;
        return [
            'score' => $score,
            'level' => $score >= 80 ? 'high' : ($allowed ? 'medium' : 'low'),
            'optimize_allowed' => $allowed,
            'threshold' => $threshold,
            'gate_reason' => $allowed ? null : "Data quality {$score}/100 is below the optimization threshold {$threshold}/100: the answer is INSUFFICIENT_DATA, not a weaker optimization (spec section 67).",
        ];
    }

    private function check(string $id, string $status, float $deduction, string $detail): array
    {
        return ['id' => $id, 'status' => $status, 'deduction' => $deduction, 'detail' => $detail];
    }
}
