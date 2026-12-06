<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\Client;
use App\Models\ConnectedAdAccount;
use App\Models\PerformanceMetric;
use App\Models\SyncRun;
use App\Models\User;
use App\Services\Advertising\Sync\AdDataSyncEngine;
use App\Services\OperationsResearch\OptimizationOrchestrator;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Mockery;
use Tests\TestCase;

/**
 * The client's own refresh: one press pulls the workspace's ad accounts and the OR
 * decision is computed on what was just pulled. The sync engine and the OR engine are
 * stubbed here so the test is about this endpoint's own rules: scoping, the cooldown,
 * and one bad provider not taking the rest down.
 */
class WorkspaceRefreshTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
    }

    private function owner(string $email): User
    {
        $user = User::firstOrCreate(['email' => $email], ['name' => 'Owner', 'password' => bcrypt('password123'), 'status' => 'active']);
        $user->syncRoles(['Owner']);
        AgencySubscription::firstOrCreate(['user_id' => $user->id], ['plan' => 'agency', 'status' => 'active']);

        return $user;
    }

    private function client(User $user, string $name): Client
    {
        return Client::create(['user_id' => $user->tenantId(), 'name' => $name, 'currency' => 'EGP']);
    }

    private function account(User $user, ?Client $client, string $provider, string $ext, string $status = 'active'): ConnectedAdAccount
    {
        return ConnectedAdAccount::create([
            'user_id' => $user->tenantId(),
            'client_id' => $client?->id,
            'provider' => $provider,
            'external_account_id' => $ext,
            'account_name' => "$provider $ext",
            'currency' => 'EGP',
            'timezone' => 'Africa/Cairo',
            'access_token' => 'token',
            'status' => $status,
        ]);
    }

    /** A sync engine that answers per account without touching any provider. */
    private function fakeEngine(callable $behaviour): void
    {
        $mock = Mockery::mock(AdDataSyncEngine::class);
        $mock->shouldReceive('syncAccount')->andReturnUsing($behaviour);
        $this->app->instance(AdDataSyncEngine::class, $mock);
    }

    private function fakeOr(callable $behaviour = null): void
    {
        $mock = Mockery::mock(OptimizationOrchestrator::class);
        $mock->shouldReceive('run')->andReturnUsing($behaviour ?? fn () => ['run_id' => 1, 'window' => ['start' => '2026-11-01', 'end' => '2026-11-30', 'days' => 30]]);
        $this->app->instance(OptimizationOrchestrator::class, $mock);
    }

    private function completedRun(ConnectedAdAccount $account): SyncRun
    {
        $account->forceFill(['last_synced_at' => now()])->save();

        return SyncRun::create([
            'connected_ad_account_id' => $account->id,
            'sync_type' => 'manual',
            'status' => 'completed',
            'started_at' => now(),
            'completed_at' => now(),
            'records_processed' => 3,
        ]);
    }

    public function test_one_press_pulls_the_workspace_accounts_and_the_decision_runs_on_the_fresh_numbers(): void
    {
        $user = $this->owner('refresh-owner@example.com');
        $client = $this->client($user, 'Acme');
        $meta = $this->account($user, $client, 'meta', 'r_m1');
        $google = $this->account($user, $client, 'google', 'r_g1');

        $this->fakeEngine(function (ConnectedAdAccount $account) {
            // The real engine writes the rows the OR engine reads; the fake does the same.
            PerformanceMetric::create([
                'connected_ad_account_id' => $account->id,
                'provider' => $account->provider,
                'date' => '2026-11-20',
                'currency' => 'EGP',
                'impressions' => 1000,
                'clicks' => 20,
                'spend' => 100,
                'conversions' => 2,
                'revenue' => 300,
            ]);

            return $this->completedRun($account);
        });

        // The OR step must see the rows the pull just wrote, not an empty table.
        $this->fakeOr(function () {
            $this->assertSame(2, PerformanceMetric::count(), 'OR ran before the pulled numbers were written.');

            return ['run_id' => 7, 'window' => ['start' => '2026-11-01', 'end' => '2026-11-30', 'days' => 30]];
        });

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(200);

        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.summary.succeeded', 2);
        $response->assertJsonPath('data.summary.failed', 0);
        $this->assertCount(2, $response->json('data.accounts'));
        $this->assertSame(['success', 'success'], array_column($response->json('data.accounts'), 'result'));
        $this->assertSame(7, $response->json('data.or.run_id'));
        $this->assertIsInt($response->json('data.elapsed_ms'));
        $this->assertNotNull($response->json('data.accounts.0.last_synced_at'));
        $this->assertSame([$meta->id, $google->id], array_column($response->json('data.accounts'), 'id'));
    }

    public function test_an_expired_token_is_reported_as_needing_reconnect_and_the_other_accounts_still_run(): void
    {
        $user = $this->owner('refresh-token@example.com');
        $client = $this->client($user, 'Acme');
        $broken = $this->account($user, $client, 'meta', 'r_broken');
        $healthy = $this->account($user, $client, 'google', 'r_ok');

        $this->fakeEngine(function (ConnectedAdAccount $account) use ($broken) {
            if ($account->id === $broken->id) {
                $account->forceFill(['status' => 'token_expired'])->save();

                return SyncRun::create([
                    'connected_ad_account_id' => $account->id,
                    'sync_type' => 'manual',
                    'status' => 'failed',
                    'started_at' => now(),
                    'completed_at' => now(),
                    'error_message' => 'OAuth token expired for meta. Re-authentication required.',
                ]);
            }

            return $this->completedRun($account);
        });
        $this->fakeOr();

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(200);

        $rows = collect($response->json('data.accounts'))->keyBy('id');
        $this->assertSame('needs_reconnect', $rows[$broken->id]['result']);
        $this->assertSame('success', $rows[$healthy->id]['result']);
        $response->assertJsonPath('data.summary.needs_reconnect', 1);
        $response->assertJsonPath('data.summary.succeeded', 1);
    }

    public function test_a_failing_decision_engine_does_not_throw_away_the_pull(): void
    {
        $user = $this->owner('refresh-or-fails@example.com');
        $client = $this->client($user, 'Acme');
        $account = $this->account($user, $client, 'meta', 'r_or_fail');

        $this->fakeEngine(fn (ConnectedAdAccount $a) => $this->completedRun($a));

        $or = Mockery::mock(OptimizationOrchestrator::class);
        $or->shouldReceive('run')->andThrow(new \RuntimeException('solver unavailable'));
        $this->app->instance(OptimizationOrchestrator::class, $or);

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(200);

        $response->assertJsonPath('data.summary.succeeded', 1);
        $response->assertJsonPath('data.or', null);
        $this->assertSame('decision_unavailable', $response->json('data.or_error'));
        $this->assertSame('success', $response->json('data.accounts.0.result'));
    }

    public function test_a_second_press_inside_the_cooldown_is_refused_with_the_seconds_left(): void
    {
        $user = $this->owner('refresh-cooldown@example.com');
        $client = $this->client($user, 'Acme');
        $account = $this->account($user, $client, 'meta', 'r_cd');

        $calls = 0;
        $this->fakeEngine(function (ConnectedAdAccount $account) use (&$calls) {
            $calls++;

            return $this->completedRun($account);
        });
        $this->fakeOr();

        $this->actingAs($user, 'sanctum')->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')->assertStatus(200);

        $second = $this->actingAs($user, 'sanctum')->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(429);

        $second->assertJsonPath('error.code', 'REFRESH_COOLDOWN');
        $this->assertGreaterThan(0, $second->json('error.retry_after_seconds'));
        $this->assertSame(1, $calls, 'The second press reached the provider.');
        $this->assertStringContainsString('اتسحبت قريب', $second->json('error.message'));
        // The account itself is still there and usable; only the pull is paused.
        $this->assertSame(1, ConnectedAdAccount::whereKey($account->id)->count());
    }

    public function test_another_agencys_workspace_is_a_404_and_nothing_is_pulled(): void
    {
        $owner = $this->owner('refresh-a@example.com');
        $stranger = $this->owner('refresh-b@example.com');
        $client = $this->client($owner, 'Acme');
        $this->account($owner, $client, 'meta', 'r_iso');

        $calls = 0;
        $this->fakeEngine(function (ConnectedAdAccount $account) use (&$calls) {
            $calls++;

            return $this->completedRun($account);
        });
        $this->fakeOr();

        $this->actingAs($stranger, 'sanctum')
            ->withHeader('X-Client-Id', (string) $client->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(404);

        $this->assertSame(0, $calls, 'A refresh reached an account of another agency.');
    }

    public function test_a_refresh_only_pulls_the_selected_workspace_accounts(): void
    {
        $user = $this->owner('refresh-two-clients@example.com');
        $first = $this->client($user, 'First');
        $second = $this->client($user, 'Second');
        $mine = $this->account($user, $first, 'meta', 'r_first');
        $theirs = $this->account($user, $second, 'google', 'r_second');

        $seen = [];
        $this->fakeEngine(function (ConnectedAdAccount $account) use (&$seen) {
            $seen[] = $account->id;

            return $this->completedRun($account);
        });
        $this->fakeOr();

        $response = $this->actingAs($user, 'sanctum')
            ->withHeader('X-Client-Id', (string) $first->id)
            ->postJson('/api/v1/workspace/refresh')
            ->assertStatus(200);

        $this->assertSame([$mine->id], $seen);
        $this->assertNotContains($theirs->id, array_column($response->json('data.accounts'), 'id'));
    }
}
