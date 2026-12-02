<?php

namespace Tests\Unit;

use App\Services\OperationsResearch\RecommendationCertificate;
use PHPUnit\Framework\TestCase;

class RecommendationCertificateTest extends TestCase
{
    private function basePayload(): array
    {
        return [
            'status' => 'ok',
            'warnings' => ['w1'],
            'run_id' => 7,
            'mathematical_model' => 'Concave exponential response curve (assumed, not fitted)',
            'objective_preflight' => ['status' => 'ready_for_source_validation', 'reason' => 'ok'],
            'solver_certificate' => ['budget_residual' => 0.0, 'budget_tolerance' => 0.01, 'stationarity_residual' => 0.0, 'stationarity_tolerance' => 1e-6, 'within_bounds' => true, 'scope' => 'kkt'],
            'data_quality' => ['channels' => ['meta' => ['checks' => [
                ['id' => 'currency', 'status' => 'pass', 'detail' => 'Single currency: EGP.'],
                ['id' => 'completeness', 'status' => 'pass', 'detail' => 'All 30 days.'],
                ['id' => 'freshness', 'status' => 'pass', 'detail' => 'Latest 2026-12-01.'],
            ]]]],
        ];
    }

    public function test_assumed_model_gives_certified_with_caveats(): void
    {
        $c = (new RecommendationCertificate)->build($this->basePayload());
        $this->assertSame('certified_with_caveats', $c['verdict']);
        $this->assertArrayNotHasKey('run_id', $c, 'Volatile run bookkeeping must not enter the certificate or the snapshot fingerprint.');
        $this->assertCount(5, $c['checks']);
    }

    public function test_currency_failure_makes_not_certified(): void
    {
        $p = $this->basePayload();
        $p['data_quality']['channels']['meta']['checks'][0] = ['id' => 'currency', 'status' => 'fail', 'detail' => 'Multiple currencies.'];
        $c = (new RecommendationCertificate)->build($p);
        $this->assertSame('not_certified', $c['verdict']);
    }

    public function test_solver_certificate_failure_makes_not_certified(): void
    {
        $p = $this->basePayload();
        $p['solver_certificate']['within_bounds'] = false;
        $c = (new RecommendationCertificate)->build($p);
        $this->assertSame('not_certified', $c['verdict']);
    }

    public function test_coverage_failure_only_warns(): void
    {
        $p = $this->basePayload();
        $p['data_quality']['channels']['meta']['checks'][1] = ['id' => 'completeness', 'status' => 'fail', 'detail' => 'Only 12 of 30 days.'];
        $c = (new RecommendationCertificate)->build($p);
        $this->assertSame('certified_with_caveats', $c['verdict']);
    }

    public function test_abstained_run_is_not_certified_with_skipped_solver(): void
    {
        $p = $this->basePayload();
        $p['status'] = 'insufficient_data';
        $c = (new RecommendationCertificate)->build($p);
        $this->assertSame('not_certified', $c['verdict']);
        $this->assertSame('skipped', $c['checks'][3]['status']);
    }

    public function test_fitted_model_passes_model_check(): void
    {
        $p = $this->basePayload();
        $p['mathematical_model'] = 'fitted:power';
        $p['model_name'] = 'fitted:power';
        $c = (new RecommendationCertificate)->build($p);
        $this->assertSame('certified', $c['verdict']);
    }
}
