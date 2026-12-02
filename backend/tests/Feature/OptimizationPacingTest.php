<?php

namespace Tests\Feature;

use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OptimizationPacingTest extends TestCase
{
    public function test_requires_authentication(): void
    {
        $this->postJson('/api/v1/analytics/optimization-pacing', ['days' => 7, 'channels' => [['channel' => 'meta', 'budget' => 100, 'daily_cap' => 20]]])->assertStatus(401);
    }

    public function test_validates_inputs(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/analytics/optimization-pacing', ['days' => 0, 'channels' => []])->assertStatus(422);
        config(['solver.python' => \Tests\SolverRuntime::python($this)]);
        $r = $this->postJson('/api/v1/analytics/optimization-pacing', ['days' => 7, 'channels' => [['channel' => 'meta', 'budget' => 100, 'daily_cap' => 10]]]);
        if ($r->json('data.status') === 'solver_unavailable') {
            $this->markTestSkipped('No Python runtime configured');
        }
        $r->assertStatus(422)->assertJsonPath('data.status', 'invalid_constraints');
    }

    public function test_cpsat_plan_matches_budgets_and_caps(): void
    {
        Sanctum::actingAs(User::factory()->create());
        config(['solver.python' => \Tests\SolverRuntime::python($this)]);
        $res = $this->postJson('/api/v1/analytics/optimization-pacing', ['days' => 7, 'channels' => [['channel' => 'meta', 'budget' => 100, 'daily_cap' => 20], ['channel' => 'google', 'budget' => 70, 'daily_cap' => 10]]]);
        if (($res->json('data.status') ?? null) === 'unavailable' || ($res->json('data.status') ?? null) === 'solver_unavailable') {
            $this->markTestSkipped('Optional OR-Tools runtime not installed');
        }
        $res->assertOk()->assertJsonPath('data.status', 'ok');
        $data = $res->json('data');
        $this->assertEqualsWithDelta(100.0, array_sum($data['plan']['meta']), 1e-6);
        $this->assertEqualsWithDelta(70.0, array_sum($data['plan']['google']), 1e-6);
        foreach ($data['plan']['meta'] as $v) {
            $this->assertLessThanOrEqual(20.0 + 1e-6, $v);
        }
        $this->assertSame('proven_optimal', $data['certificate']['optimality']);
    }
}
