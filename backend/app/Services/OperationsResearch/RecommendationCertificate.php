<?php

namespace App\Services\OperationsResearch;

/**
 * DIOS-style recommendation certificate: one visible verdict assembled from the
 * checks that already gate every optimization run (data-quality rubric, objective
 * preflight, solver certificate, model mode). It never upgrades a result: a
 * failed check only lowers the verdict, never raises it. The certificate restates
 * evidence that produced the run; it does not add proof.
 */
final class RecommendationCertificate
{
    public function build(array $payload): array
    {
        $status = (string) ($payload['status'] ?? 'unknown');
        $checks = [];

        // 1. Units: one currency per channel, so amounts are comparable.
        $unitFails = [];
        foreach (($payload['data_quality']['channels'] ?? []) as $name => $c) {
            foreach (($c['checks'] ?? []) as $ch) {
                if (($ch['id'] ?? '') === 'currency' && ($ch['status'] ?? '') === 'fail') {
                    $unitFails[] = $name;
                }
            }
        }
        $checks[] = [
            'id' => 'units',
            'status' => $unitFails === [] ? 'pass' : 'fail',
            'detail' => $unitFails === []
                ? 'Single currency per channel; amounts are comparable.'
                : 'Currency problems in: ' . implode(', ', $unitFails) . '.',
        ];

        // 2. Data coverage: completeness and freshness inside the window.
        $covFails = [];
        foreach (($payload['data_quality']['channels'] ?? []) as $name => $c) {
            foreach (($c['checks'] ?? []) as $ch) {
                if (in_array(($ch['id'] ?? ''), ['completeness', 'freshness'], true) && ($ch['status'] ?? '') === 'fail') {
                    $covFails[] = $name . ': ' . (string) ($ch['detail'] ?? '');
                }
            }
        }
        $checks[] = [
            'id' => 'data_coverage',
            'status' => $covFails === [] ? 'pass' : 'warn',
            'detail' => $covFails === []
                ? 'Every included channel has complete, fresh data in the window.'
                : implode(' | ', $covFails),
        ];

        // 3. Objective source preflight.
        $pf = $payload['objective_preflight'] ?? [];
        $pfStatus = (string) ($pf['status'] ?? 'not_run');
        $checks[] = [
            'id' => 'objective_source',
            'status' => $pfStatus === 'ready_for_source_validation' ? 'pass' : 'fail',
            'detail' => (string) ($pf['reason'] ?? $pfStatus),
        ];

        // 4. Solver certificate: identity, optimality gap and bound/stationarity checks.
        if ($status === 'ok') {
            $cert = $payload['solver_certificate'] ?? [];
            $gapOk = ! isset($cert['mip_gap']) || (is_numeric($cert['mip_gap']) && $cert['mip_gap'] <= 1e-8);
            $boundsOk = ($cert['within_bounds'] ?? true) === true
                && (! isset($cert['budget_residual'], $cert['budget_tolerance']) || abs((float) $cert['budget_residual']) <= (float) $cert['budget_tolerance'])
                && (! isset($cert['stationarity_residual'], $cert['stationarity_tolerance']) || abs((float) $cert['stationarity_residual']) <= (float) $cert['stationarity_tolerance'])
                && (($cert['independent_feasibility_checked'] ?? true) === true);
            $checks[] = [
                'id' => 'solver',
                'status' => $gapOk && $boundsOk ? 'pass' : 'fail',
                'detail' => ($cert['solver'] ?? $cert['scope'] ?? 'internal solver') . ($gapOk && $boundsOk ? ': solution verified against the stated limits.' : ': certificate check FAILED; treat the scenario as unverified.'),
            ];
        } else {
            $checks[] = ['id' => 'solver', 'status' => 'skipped', 'detail' => 'No scenario produced; nothing to certify.'];
        }

        // 5. Model honesty: which channels run on fitted curves vs the assumed curve.
        $model = (string) ($payload['model_name'] ?? $payload['mathematical_model'] ?? '');
        $assumed = str_contains($model, 'assumed') || str_contains((string) ($payload['mathematical_model'] ?? ''), 'assumed');
        $checks[] = [
            'id' => 'model_mode',
            'status' => $assumed ? 'warn' : 'pass',
            'detail' => $assumed
                ? 'Assumed response curve (not fitted from your history): scenario is illustrative, not measured.'
                : 'Fitted curves from your history; per-channel fit quality is reported with the result.',
        ];

        $worst = 'pass';
        foreach ($checks as $c) {
            if ($c['status'] === 'fail') { $worst = 'fail'; break; }
            if ($c['status'] === 'warn') { $worst = 'warn'; }
        }
        $verdict = $status !== 'ok' || $worst === 'fail'
            ? 'not_certified'
            : ($worst === 'warn' ? 'certified_with_caveats' : 'certified');

        return [
            'verdict' => $verdict,
            'checks' => $checks,
            'caveats' => array_values($payload['warnings'] ?? []),
            'engine' => OptimizationOrchestrator::ENGINE,
            'engine_version' => OptimizationOrchestrator::ENGINE_VERSION,
            'run_id' => $payload['run_id'] ?? null,
            'note' => 'Assembled from the same gates that produced this run. It restates the evidence honestly; it is not an external audit and adds no proof of its own.',
        ];
    }
}
