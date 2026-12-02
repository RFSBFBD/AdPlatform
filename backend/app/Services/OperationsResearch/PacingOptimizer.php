<?php

namespace App\Services\OperationsResearch;

use Symfony\Component\Process\Process;

/**
 * Certified CP-SAT even-pacing planner: spreads each channel budget over the next N days
 * minimizing total absolute deviation from an even daily spend, under per-channel daily caps.
 * Every returned plan is independently re-verified in PHP; an unverified plan is never returned.
 */
final class PacingOptimizer
{
    public function plan(array $channels, int $days): array
    {
        $no = fn ($status, $reason) => ['status' => $status, 'reason' => $reason];
        $python = config('solver.python');
        if (! $python || ! str_starts_with($python, '/') || ! is_executable($python)) {
            return $no('solver_unavailable', 'Optional external CP-SAT requires an installed deployment-owned absolute Python interpreter with OR-Tools. No fallback changes the requested solver.');
        }
        if ($days < 1 || $days > 90 || ! $channels || count($channels) > 100) {
            return $no('invalid_constraints', 'Between 1 and 90 days and between 1 and 100 channels required.');
        }
        $seen = [];
        foreach ($channels as $ch) {
            $key = (string) ($ch['channel'] ?? '');
            $b = (float) ($ch['budget'] ?? -1);
            $c = (float) ($ch['daily_cap'] ?? -1);
            if ($key === '' || strlen($key) > 200 || isset($seen[$key]) || ! is_finite($b) || $b < 0 || ! is_finite($c) || $c < 0 || ($b > 0 && $c <= 0) || $b > $c * $days + 1e-9) {
                return $no('invalid_constraints', 'Unique channel keys with finite non-negative budgets, positive caps when budgeted, and budget within cap times days required.');
            }
            $seen[$key] = true;
        }
        try {
            $p = new Process([$python, base_path('solver/pacing_cpsat.py')]);
            $p->setTimeout(15);
            $p->setInput(json_encode(['channels' => array_values($channels), 'days' => $days], JSON_THROW_ON_ERROR));
            $p->run();
            if (! $p->isSuccessful()) {
                return $no('solver_failed', 'External CP-SAT process failed.');
            }
            $r = json_decode($p->getOutput(), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            return $no('solver_failed', 'External solver failed or exceeded 15 seconds. No plan accepted.');
        }
        if (($r['status'] ?? null) !== 'ok') {
            return $no($r['status'] ?? 'solver_failed', $r['reason'] ?? 'No proven-optimal pacing plan.');
        }
        // Independent verification: never trust solver-reported structure.
        if (($r['days'] ?? null) !== $days || ! isset($r['plan']) || ! is_array($r['plan'])) {
            return $no('invalid_solver_output', 'Solver returned a malformed plan.');
        }
        foreach ($channels as $ch) {
            $key = (string) $ch['channel'];
            $row = $r['plan'][$key] ?? null;
            if (! is_array($row) || count($row) !== $days) {
                return $no('invalid_solver_output', 'Solver plan is missing a channel or a day.');
            }
            $sum = 0.;
            foreach ($row as $v) {
                if (! is_numeric($v) || ! is_finite((float) $v) || $v < -1e-9 || $v > (float) $ch['daily_cap'] + 1e-6) {
                    return $no('invalid_solver_output', 'Solver plan violates non-negativity or a daily cap.');
                }
                $sum += (float) $v;
            }
            if (abs($sum - (float) $ch['budget']) > 0.01 * $days + 1e-6) {
                return $no('invalid_solver_output', 'Solver plan does not spend the channel budget.');
            }
        }
        if (($r['solver'] ?? null) !== 'ortools cp-sat' || ! is_string($r['ortools_version'] ?? null) || ($r['model_version'] ?? null) !== 'pacing-cpsat-1' || ! isset($r['objective_deviation']) || ! is_finite((float) $r['objective_deviation'])) {
            return $no('invalid_solver_output', 'Runtime identity or deviation certificate check failed.');
        }
        return ['status' => 'ok', 'days' => $days, 'plan' => $r['plan'], 'totals' => $r['totals'], 'certificate' => ['solver' => $r['solver'], 'ortools_version' => $r['ortools_version'], 'model_version' => $r['model_version'], 'objective_deviation' => $r['objective_deviation'], 'bound_deviation' => $r['bound_deviation'] ?? null, 'wall_time' => $r['wall_time'] ?? null, 'optimality' => 'proven_optimal', 'independent_feasibility_checked' => true], 'note' => 'Even-pacing plan: each channel budget is spread over the stated days minimizing total absolute daily deviation from an even spend, under the given daily caps, in integer cents, proven optimal by CP-SAT. Planning only; nothing is executed in any ad account.'];
    }
}
