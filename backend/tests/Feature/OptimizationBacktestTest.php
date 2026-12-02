<?php

namespace Tests\Feature;

use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

final class OptimizationBacktestTest extends TestCase
{
    use DatabaseTransactions;

    private function seedHistory(User $u, string $provider = 'meta'): ConnectedAdAccount
    {
        $a = ConnectedAdAccount::create(['user_id' => $u->id, 'provider' => $provider, 'external_account_id' => 'bt1', 'account_name' => 'BT', 'currency' => 'EGP', 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active']);
        for ($i = 40; $i >= 1; $i--) {
            $spend = 50 + ($i % 7) * 20; // varying spend levels so a curve can be identified
            PerformanceMetric::create(['connected_ad_account_id' => $a->id, 'provider' => $provider, 'date' => now()->subDays($i)->toDateString(), 'currency' => 'EGP', 'spend' => $spend, 'conversion_value' => 12 * sqrt($spend), 'impressions' => 1000, 'clicks' => 50, 'conversions' => 5]);
        }

        return $a;
    }

    public function test_backtest_returns_prediction_and_opportunity(): void
    {
        $u = User::factory()->create();
        $this->seedHistory($u);
        $r = $this->actingAs($u, 'sanctum')->postJson('/api/v1/analytics/optimization-backtest', ['evaluation_days' => 7]);
        $r->assertOk()->assertJsonPath('success', true)->assertJsonPath('data.status', 'ok')
            ->assertJsonPath('data.evaluation_days', 7)
            ->assertJsonStructure(['data' => ['portfolio' => ['eval_spend', 'actual_revenue', 'modeled_revenue_at_actual_spend', 'modeled_revenue_at_optimal_spend', 'opportunity_gain_rel', 'prediction_error_rel'], 'caveats']]);
        $this->assertNotEmpty($r->json('data.channels'));
        $this->assertSame('meta', $r->json('data.channels.0.channel'));
    }

    public function test_backtest_abstains_without_history(): void
    {
        $u = User::factory()->create();
        $r = $this->actingAs($u, 'sanctum')->postJson('/api/v1/analytics/optimization-backtest', []);
        $r->assertOk()->assertJsonPath('data.status', 'no_accounts');
    }

    public function test_backtest_validates_evaluation_days(): void
    {
        $u = User::factory()->create();
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/analytics/optimization-backtest', ['evaluation_days' => 40])->assertStatus(422);
    }
}
