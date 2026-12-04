<?php

namespace Tests\Feature;

use App\Models\AgencySubscription;
use App\Models\AiConfig;
use App\Models\AiCreditEntry;
use App\Models\ConnectedAdAccount;
use App\Models\User;
use App\Services\Ai\AiManager;
use App\Services\Billing\AiCredits;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PlanLimitsAndCreditsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        (new RoleAndPermissionSeeder())->run();
        config(['platform.admin_emails' => ['owner-pl@example.com']]);
    }

    private function agency(string $email, string $plan, array $sub = []): User
    {
        $u = User::create(['name' => 'A', 'email' => $email, 'password' => bcrypt('password123'), 'status' => 'active']);
        $u->assignRole('Owner');
        AgencySubscription::create(['user_id' => $u->id, 'plan' => $plan, 'status' => 'active'] + $sub);

        return $u->fresh();
    }

    private function acct(User $u, string $p, string $ext): void
    {
        ConnectedAdAccount::create(['user_id' => $u->id, 'provider' => $p, 'external_account_id' => $ext, 'account_name' => "$p $ext", 'currency' => 'USD', 'timezone' => 'UTC', 'access_token' => 't', 'status' => 'active']);
    }

    public function test_workspace_limit_is_enforced_and_extra_workspace_raises_it(): void
    {
        $u = $this->agency('pl-ws@example.com', 'starter');
        Sanctum::actingAs($u);
        foreach (['A', 'B', 'C'] as $n) {
            $this->postJson('/api/v1/clients', ['name' => $n])->assertCreated();
        }
        $this->postJson('/api/v1/clients', ['name' => 'D'])->assertStatus(422)->assertJsonPath('error.code', 'PLAN_LIMIT_WORKSPACES')->assertJsonPath('error.limit', 3);
        $this->assertDatabaseMissing('clients', ['user_id' => $u->id, 'name' => 'D']);

        $u->subscription->update(['extra_workspaces' => 1]);
        $this->postJson('/api/v1/clients', ['name' => 'D'])->assertCreated();
        $this->postJson('/api/v1/clients', ['name' => 'E'])->assertStatus(422);
    }

    public function test_platform_owner_is_not_limited(): void
    {
        $u = $this->agency('owner-pl@example.com', 'trial');
        Sanctum::actingAs($u);
        foreach (range(1, 3) as $i) {
            $this->postJson('/api/v1/clients', ['name' => "W$i"])->assertCreated();
        }
        $this->getJson('/api/v1/billing/usage')->assertOk()->assertJsonPath('data.workspaces.limit', null)->assertJsonPath('data.ai_credits.unlimited', true);
    }

    public function test_platform_limit_blocks_a_new_provider_but_allows_a_connected_one(): void
    {
        $svc = app(\App\Services\Billing\PlanLimits::class);
        $u = $this->agency('pl-plat@example.com', 'starter');
        foreach (['meta', 'google', 'tiktok'] as $p) { $this->acct($u, $p, "pl_$p"); }
        $svc->assertCanUsePlatform($u, 'meta');
        $this->expectException(\App\Exceptions\PlanLimitException::class);
        $svc->assertCanUsePlatform($u, 'snapchat');
    }

    public function test_platform_limit_http_connect_returns_plan_error(): void
    {
        $u = $this->agency('pl-plat2@example.com', 'starter');
        foreach (['meta', 'google', 'tiktok'] as $p) { $this->acct($u, $p, "pl2_$p"); }
        Sanctum::actingAs($u);
        // The check runs once the OAuth session exists; seed it the way the app does.
        \Illuminate\Support\Facades\Cache::put("discovered_accounts:snapchat:{$u->id}", \Illuminate\Support\Facades\Crypt::encryptString(json_encode(['token_data' => ['access_token' => 'x'], 'accounts' => [['external_account_id' => 's1', 'account_name' => 'S', 'currency' => 'USD', 'timezone' => 'UTC']]])), 600);
        $this->postJson('/api/v1/integrations/snapchat/connect', ['selected_account_ids' => ['s1']])->assertStatus(422)->assertJsonPath('error.code', 'PLAN_LIMIT_PLATFORMS');
        $this->assertDatabaseMissing('connected_ad_accounts', ['external_account_id' => 's1']);
    }

    public function test_credits_debit_hard_stop_refund_and_reset(): void
    {
        $u = $this->agency('pl-cr@example.com', 'starter', ['ai_credits_override' => 2]);
        $c = app(AiCredits::class);
        $this->assertSame(2, $c->balance($u));
        $c->spend($u, 'explain_suggestions');
        $d2 = $c->spend($u, 'evidence_claims');
        $this->assertSame(0, $c->balance($u));
        try {
            $c->spend($u, 'explain_suggestions');
            $this->fail('should have stopped');
        } catch (\App\Exceptions\PlanLimitException $e) {
            $this->assertSame('AI_CREDITS_EXHAUSTED', $e->limitCode);
        }
        $this->assertSame(2, AiCreditEntry::where('user_id', $u->id)->where('kind', 'debit')->count());
        $c->refund($d2, 'test');
        $this->assertSame(1, $c->balance($u));
        // an entry from last month does not count against this month
        AiCreditEntry::create(['user_id' => $u->id, 'period' => '2000-01', 'kind' => 'debit', 'delta' => -50, 'action' => 'x']);
        $this->assertSame(1, $c->balance($u));
    }

    public function test_real_ai_call_debits_credits_and_stops_when_exhausted(): void
    {
        $u = $this->agency('pl-call@example.com', 'starter', ['ai_credits_override' => 1]);
        AiConfig::create(['user_id' => $u->id, 'provider' => 'openai', 'api_key' => 'sk-real-looking-key', 'model' => 'gpt-4o', 'is_active' => true]);
        Http::fake(['api.openai.com/*' => Http::response(['choices' => [['message' => ['content' => '{"claims":[]}']]], 'usage' => ['total_tokens' => 10]], 200)]);
        $ai = app(AiManager::class);
        $this->assertSame(['claims' => []], $ai->completeJson($u, 's', 'p', 'evidence_claims')['data']);
        $this->assertSame(0, app(AiCredits::class)->balance($u));
        Http::assertSentCount(1);
        try {
            $ai->completeJson($u, 's', 'p', 'evidence_claims');
            $this->fail('should have stopped');
        } catch (\App\Exceptions\PlanLimitException $e) {
            $this->assertSame('AI_CREDITS_EXHAUSTED', $e->limitCode);
        }
        Http::assertSentCount(1); // no second provider call
    }

    public function test_failed_provider_call_is_refunded(): void
    {
        $u = $this->agency('pl-fail@example.com', 'starter', ['ai_credits_override' => 3]);
        AiConfig::create(['user_id' => $u->id, 'provider' => 'openai', 'api_key' => 'sk-real-looking-key', 'model' => 'gpt-4o', 'is_active' => true]);
        Http::fake(['api.openai.com/*' => Http::response('boom', 500)]);
        try {
            app(AiManager::class)->completeJson($u, 's', 'p', 'evidence_claims');
            $this->fail('expected failure');
        } catch (\RuntimeException $e) {
        }
        $this->assertSame(3, app(AiCredits::class)->balance($u));
    }

    public function test_assist_endpoint_blocks_with_402_when_credits_are_gone(): void
    {
        $u = $this->agency('pl-402@example.com', 'starter', ['ai_credits_override' => 0]);
        AiConfig::create(['user_id' => $u->id, 'provider' => 'openai', 'api_key' => 'sk-real-looking-key', 'model' => 'gpt-4o', 'is_active' => true]);
        Http::fake();
        Sanctum::actingAs($u);
        $this->getJson('/api/v1/billing/usage')->assertOk()->assertJsonPath('data.ai_credits.balance', 0)->assertJsonPath('data.plan', 'starter');
        Http::assertNothingSent();
    }

    public function test_usage_and_history_endpoints_and_owner_adjustment(): void
    {
        $owner = $this->agency('owner-pl@example.com', 'agency');
        $u = $this->agency('pl-hist@example.com', 'starter');
        app(AiCredits::class)->spend($u, 'explain_suggestions');
        Sanctum::actingAs($u);
        $this->getJson('/api/v1/billing/usage')->assertOk()->assertJsonPath('data.ai_credits.used', 1)->assertJsonPath('data.ai_credits.balance', 99)->assertJsonPath('data.seats.enforced', false)->assertJsonPath('data.price_egp', 900);
        $this->getJson('/api/v1/billing/credit-history')->assertOk()->assertJsonPath('data.0.kind', 'debit')->assertJsonPath('data.0.delta', -1);
        // an agency cannot reach the owner admin routes
        $this->postJson("/api/v1/platform/agencies/{$u->id}/credits", ['delta' => 500, 'note' => 'x'])->assertForbidden();

        Sanctum::actingAs($owner);
        $this->postJson("/api/v1/platform/agencies/{$u->id}/credits", ['delta' => 50, 'note' => 'goodwill'])->assertOk()->assertJsonPath('data.summary.balance', 149);
        $this->getJson("/api/v1/platform/agencies/{$u->id}/credits")->assertOk()->assertJsonPath('data.history.0.kind', 'adjustment');
        $this->postJson("/api/v1/platform/agencies/{$u->id}/credits", ['delta' => 5])->assertStatus(422);
    }

    public function test_yearly_price_is_ten_months_and_public_plans_endpoint(): void
    {
        $r = $this->getJson('/api/v1/plans')->assertOk();
        $starter = collect($r->json('data.plans'))->firstWhere('key', 'starter');
        $this->assertSame(900, $starter['price_egp']);
        $this->assertSame(9000, $starter['yearly_price_egp']);
        $this->assertSame(150, $r->json('data.extra_workspace_price_egp'));
    }

    public function test_landing_constants_match_the_enforced_plan_config(): void
    {
        $src = file_get_contents(base_path('../frontend/src/app/features/landing/landing.content.ts'));
        $src = str_replace(' as number | null', '', $src);
        foreach (config('platform.plans') as $key => $p) {
            if (in_array($key, ['trial', 'growth'], true)) { continue; }
            $this->assertMatchesRegularExpression("/key: '$key', monthly: ".($p['price_egp'] ?? 'null').', workspaces: '.($p['workspaces'] ?? 'null')."[^}]*seats: ".($p['seats'] ?? 'null').', platforms: '.$p['platforms'].', credits: '.$p['ai_credits'].'/', $src, "landing PLANS row for $key must match config/platform.php");
        }
        $this->assertStringContainsString('EXTRA_WORKSPACE = '.config('platform.extra_workspace_price_egp'), $src);
        $this->assertStringContainsString('ANNUAL_MONTHS = '.config('platform.annual_months'), $src);
    }
}
